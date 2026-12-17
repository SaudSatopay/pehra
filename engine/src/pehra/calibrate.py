"""Calibration and proof.

Three scoreboards, never mixed:
  reported_nights  trained on readings before 2026, tested on 2026's reported nights
  every_night      every night of winter 2024-25 at stations with a daily record,
                   each night judged with that night's own reading left out
  live             nights watched since deployment (filled by the running system)

Run:  uv run python -m pehra.calibrate
"""

from __future__ import annotations

import json
import re
from collections import Counter
from dataclasses import asdict, dataclass, replace
from datetime import date, datetime, time, timedelta
from functools import cache
from pathlib import Path

from pehra import store
from pehra.decide import CALL, CALL_AT, HEADS_UP_AT, QUIET, decide
from pehra.gap import MIN_CLEAR_NIGHTS, PRIOR_MIN_SD, PlaceMemory, fit_memory, nearest_memory
from pehra.models import IST, Field, NightForecast, StationNight
from pehra.night import FOG_FULL_RH, FOG_STARTS_RH, summarise
from pehra.openmeteo import parse_previous_runs
from pehra.thresholds import threshold_for
from pehra.verdict import classify, frost_observed

REFERENCE_CROP = "vegetable"  # the most frost-tender crop: danger at 2 C
SPLIT = date(2026, 1, 1)
DAILY_PLACES = ("churu", "hisar")
WRONG = ("miss", "false_alarm", "heads_up_frost")
REPO = Path(__file__).resolve().parents[3]


@dataclass(frozen=True)
class NightResult:
    place_id: str
    evening: date
    morning_of: date
    forecast_min: float
    estimate_mean: float
    estimate_sd: float
    gap_used: float
    station_min: float
    state: str
    probability: float
    outcome: str
    baseline_state: str  # a plain rule: alert only if the raw forecast reaches the threshold
    baseline_outcome: str
    learning: bool
    series: str
    source_url: str


@dataclass(frozen=True)
class Evaluation:
    nights: tuple[NightResult, ...]
    counts: dict[str, int]
    baseline_counts: dict[str, int]
    trained_on: tuple[date, ...]
    memories: dict[str, PlaceMemory]


@cache
def _forecast(place_id: str, evening: date) -> NightForecast | None:
    try:
        payload = store.load_recorded(place_id, evening)
    except FileNotFoundError:
        return None
    forecast = parse_previous_runs(payload, place_id, evening)
    return forecast if summarise(forecast) is not None else None


def _pairs(rows: list[StationNight]) -> list[tuple[NightForecast, StationNight]]:
    pairs = []
    for row in rows:
        forecast = _forecast(row.place_id, row.morning_of - timedelta(days=1))
        if forecast is not None:
            pairs.append((forecast, row))
    return pairs


def _daily_rows(place_ids: tuple[str, ...]) -> list[StationNight]:
    return [row for place_id in place_ids for row in store.load_daily(place_id)]


def _judge(forecast: NightForecast, row: StationNight,
           memories: dict[str, PlaceMemory]) -> NightResult:
    place = store.load_places()[row.place_id]
    field = Field(id=place.id, name="", lat=place.lat, lon=place.lon, crop=REFERENCE_CROP)
    memory = memories.get(place.id) or nearest_memory(place.lat, place.lon, memories)
    now = datetime.combine(forecast.evening, time(16, 30), IST)
    decision = decide(forecast, field, memory, now, place=place)
    threshold = threshold_for(field, forecast.evening)
    frost = frost_observed(row.minimum_c, threshold)
    baseline = CALL if decision.estimate.forecast_min <= threshold else QUIET
    return NightResult(
        place_id=place.id, evening=forecast.evening, morning_of=row.morning_of,
        forecast_min=decision.estimate.forecast_min, estimate_mean=decision.estimate.mean,
        estimate_sd=decision.estimate.sd, gap_used=decision.estimate.gap_used,
        station_min=row.minimum_c, state=decision.state, probability=decision.probability,
        outcome=classify(decision.state, frost), baseline_state=baseline,
        baseline_outcome=classify(baseline, frost), learning=decision.learning,
        series=row.series, source_url=row.source_url,
    )


def _evaluation(nights: list[NightResult], trained_on: list[date],
                memories: dict[str, PlaceMemory]) -> Evaluation:
    nights = sorted(nights, key=lambda n: (n.morning_of, n.place_id))
    return Evaluation(
        nights=tuple(nights),
        counts=dict(Counter(n.outcome for n in nights)),
        baseline_counts=dict(Counter(n.baseline_outcome for n in nights)),
        trained_on=tuple(sorted(set(trained_on))),
        memories=memories,
    )


def evaluate_reported(split: date = SPLIT) -> Evaluation:
    """Learn from every reading before `split`; test on the reported nights from it onward."""
    reported = store.load_stations()
    train_rows = [r for r in reported + _daily_rows(DAILY_PLACES) if r.morning_of < split]
    train = _pairs(train_rows)
    memories = fit_memory(train, store.load_places())
    test = _pairs([r for r in reported if r.morning_of >= split])
    nights = [_judge(forecast, row, memories) for forecast, row in test]
    return _evaluation(nights, [row.morning_of for _, row in train], memories)


def evaluate_every_night(place_ids: tuple[str, ...] = DAILY_PLACES,
                         tamper: dict[tuple[str, date], float] | None = None) -> Evaluation:
    """Every night of the winter at the daily stations, each with its own reading left out."""
    tamper = tamper or {}
    daily = [replace(r, minimum_c=tamper.get((r.place_id, r.morning_of), r.minimum_c))
             for r in _daily_rows(DAILY_PLACES)]
    others = [r for r in store.load_stations()
              if r.morning_of < SPLIT and r.place_id not in DAILY_PLACES]
    pairs = _pairs(daily + others)
    places = store.load_places()
    nights = []
    for forecast, row in pairs:
        if row.kind != "daily" or row.place_id not in place_ids:
            continue
        rest = [p for p in pairs
                if (p[1].place_id, p[1].morning_of) != (row.place_id, row.morning_of)]
        nights.append(_judge(forecast, row, fit_memory(rest, places)))
    return _evaluation(nights, [row.morning_of for _, row in pairs], fit_memory(pairs, places))


def wrong_nights(evaluation: Evaluation) -> list[NightResult]:
    return [n for n in evaluation.nights if n.outcome in WRONG]


def _night_dict(night: NightResult) -> dict:
    data = asdict(night)
    data["evening"] = night.evening.isoformat()
    data["morning_of"] = night.morning_of.isoformat()
    return data


FROST_OUTCOMES = ("hit", "miss", "heads_up_frost")


def _first_run(current: list[dict]) -> dict:
    """The first full test, run on 17 Dec 2026 before the fog rule existed. Never regenerated."""
    record = json.loads((store.DATA_DIR / "first_run.json").read_text(encoding="utf-8"))
    now = {(n["place_id"], n["morning_of"]): n for n in current}
    changed = []
    for night in record["nights"]:
        after = now.get((night["place_id"], night["morning_of"]))
        if after and after["state"] != night["state"]:
            changed.append({**night, "state_now": after["state"], "outcome_now": after["outcome"],
                            "estimate_now": after["estimate_mean"]})
    frost_same = all(
        now[(n["place_id"], n["morning_of"])]["state"] == n["state"]
        for n in record["nights"]
        if n["outcome"] in FROST_OUTCOMES and (n["place_id"], n["morning_of"]) in now
    )
    misses = [n["station_min"] - n["estimate_mean"] for n in changed]
    spread = [round(min(misses), 1), round(max(misses), 1)] if misses else None
    return {**record, "changed": changed, "frost_calls_unchanged": frost_same,
            "changed_error_range": spread}


def _farm_offsets() -> list[float]:
    """How far below the Met Centre the research farm read, on mornings that have both."""
    reference = {(r.place_id, r.morning_of): r.minimum_c for r in store.load_stations()}
    offsets = []
    for (place_id, morning), value in reference.items():
        for other in store.load_other_thermometers(place_id, morning):
            offsets.append(round(value - other.minimum_c, 1))
    return sorted(offsets)


def build_proof() -> dict:
    reported = evaluate_reported()
    every = evaluate_every_night()
    nights = [_night_dict(n) for n in reported.nights]
    headline = next(n for n in reported.nights
                    if n.place_id == "fatehpur" and n.morning_of == date(2026, 12, 14))
    frost = [n for n in reported.nights if n.outcome in FROST_OUTCOMES]
    clear = [n for n in reported.nights if n.outcome not in FROST_OUTCOMES]
    # The night the estimate ran furthest below the thermometer while the call was still right.
    overshoot = min((n for n in reported.nights if n.outcome == "hit"),
                    key=lambda n: n.estimate_mean - n.station_min)
    return {
        "method": {
            "reference_crop": REFERENCE_CROP,
            "danger_temperature_c": 2.0,
            "call_at_probability": CALL_AT,
            "heads_up_at_probability": HEADS_UP_AT,
            "fog_starts_rh": FOG_STARTS_RH,
            "fog_full_rh": FOG_FULL_RH,
            "trained_before": SPLIT.isoformat(),
            "forecast": "Open-Meteo default model, the run made a day earlier",
        },
        "headline": _night_dict(headline),
        "tally": {
            "nights": len(reported.nights),
            "frost_nights": len(frost),
            "pehra_called": sum(n.state == CALL for n in frost),
            "pehra_heads_up": sum(n.outcome == "heads_up_frost" for n in frost),
            "pehra_missed": sum(n.outcome == "miss" for n in frost),
            "plain_called": sum(n.baseline_state == CALL for n in frost),
            "clear_nights": len(clear),
            "false_alarms": sum(n.outcome == "false_alarm" for n in clear),
            "plain_false_alarms": sum(n.baseline_outcome == "false_alarm" for n in clear),
        },
        "overshoot": {"place_id": overshoot.place_id,
                      "morning_of": overshoot.morning_of.isoformat(),
                      "estimate_mean": overshoot.estimate_mean,
                      "station_min": overshoot.station_min},
        "memories": {k: asdict(m) for k, m in sorted(reported.memories.items())},
        "places": {k: {"name_en": place.name_en, "name_hi": place.name_hi}
                   for k, place in sorted(store.load_places().items())},
        "reported_nights": {
            "counts": reported.counts,
            "baseline_counts": reported.baseline_counts,
            "nights": nights,
        },
        "first_run": _first_run(nights),
        "second_thermometer_reads_lower_by": _farm_offsets(),
        "every_night": {
            "places": list(DAILY_PLACES),
            "period": "2024-12-02 to 2025-02-28",
            "counts": every.counts,
            "baseline_counts": every.baseline_counts,
            "nights": [_night_dict(n) for n in every.nights],
        },
        "live": {"since": None, "counts": {}, "nights": []},
    }


OUTCOME_WORDS = {
    "hit": "called, frost came", "miss": "stayed quiet, frost came",
    "false_alarm": "called, no frost", "correct_quiet": "stayed quiet, no frost",
    "heads_up_frost": "heads-up only, frost came", "heads_up_clear": "heads-up, no frost",
    "unknown": "no reading", "not_scored": "not scored",
}
ORDER = ("hit", "heads_up_frost", "miss", "false_alarm", "heads_up_clear", "correct_quiet")


def _count_rows(counts: dict, baseline: dict, first: dict | None = None) -> str:
    extra = " First run |" if first is not None else ""
    lines = [f"| Outcome | Pehra |{extra} Plain forecast rule |",
             "|---|---|---|---|" if first is not None else "|---|---|---|"]
    for key in ORDER:
        if counts.get(key) or baseline.get(key) or (first or {}).get(key):
            middle = f" {first.get(key, 0)} |" if first is not None else ""
            lines.append(f"| {OUTCOME_WORDS[key].capitalize()} | {counts.get(key, 0)} |{middle} "
                         f"{baseline.get(key, 0)} |")
    return "\n".join(lines)


def _night_rows(nights: list[dict]) -> str:
    lines = ["| Morning of | Place | Forecast low | Pehra's estimate | Thermometer | Pehra "
             "| Result | Plain forecast rule |", "|---|---|---|---|---|---|---|---|"]
    for n in nights:
        lines.append(
            f"| {n['morning_of']} | {n['place_id'].capitalize()} | {n['forecast_min']:.1f} "
            f"| {n['estimate_mean']:.1f} ± {n['estimate_sd']:.1f} | [{n['station_min']:.1f}]"
            f"({n['source_url']}) | {n['state']}{' (learning)' if n['learning'] else ''} "
            f"| {OUTCOME_WORDS[n['outcome']]} | {OUTCOME_WORDS[n['baseline_outcome']]} |")
    return "\n".join(lines)


def _changed_rows(changed: list[dict]) -> str:
    lines = ["| Morning of | Place | Forecast low | Thermometer | First run | With the fog rule |",
             "|---|---|---|---|---|---|"]
    for n in changed:
        lines.append(
            f"| {n['morning_of']} | {n['place_id'].capitalize()} | {n['forecast_min']:.1f} "
            f"| [{n['station_min']:.1f}]({n['source_url']}) "
            f"| {n['state']}, estimate {n['estimate_mean']:.1f} "
            f"| {n['state_now']}, estimate {n['estimate_now']:.1f} |")
    return "\n".join(lines)


def render_markdown(proof: dict) -> str:
    head, tally, first = proof["headline"], proof["tally"], proof["first_run"]
    reported, every, method = proof["reported_nights"], proof["every_night"], proof["method"]
    over = proof["overshoot"]
    wrong = [n for n in reported["nights"] if n["outcome"] in WRONG]
    every_wrong = [n for n in every["nights"] if n["outcome"] in WRONG]
    ec, eb = every["counts"], every["baseline_counts"]
    every_frost = ec.get("hit", 0) + ec.get("heads_up_frost", 0) + ec.get("miss", 0)
    every_result = (
        f"frost came on {every_frost} nights: Pehra called {ec.get('hit', 0)}, gave a heads-up "
        f"on {ec.get('heads_up_frost', 0)} and missed {ec.get('miss', 0)}; the plain forecast "
        f"rule called {eb.get('hit', 0)}.")
    learning_rule = (f"fewer than {MIN_CLEAR_NIGHTS} clear, calm nights measured before 2026. "
                     f"Such a place is held at a spread of at least {PRIOR_MIN_SD:.0f} °C,")
    fatehpur = proof["memories"]["fatehpur"]
    lower = proof["second_thermometer_reads_lower_by"]
    memory_lines = ["| Place | Clear, calm nights: gap | Nights | Other nights: gap | Nights |",
                    "|---|---|---|---|---|"]
    for place, m in proof["memories"].items():
        other_n = m["n_other"] or "borrowed"
        memory_lines.append(
            f"| {place.capitalize()} | {m['gap_clear_mean']:.1f} ± {m['gap_clear_sd']:.1f} "
            f"| {m['n']} | {m['gap_other_mean']:.1f} ± {m['gap_other_sd']:.1f} | {other_n} |")
    same = ("The same frost nights were called before and after the rule."
            if first["frost_calls_unchanged"] else
            "The rule also changed the call on at least one frost night; see the table above.")
    return f"""# Proof

Generated by `uv run python -m pehra.calibrate` from the recorded data in `engine/data`.
No number on this page is typed by hand. All temperatures are in °C at screen height.

**The test.** Pehra learned each place's gap only from readings taken before 1 January 2026.
It was then run on the {tally['nights']} nights of 2026 for which a dated thermometer reading
was found, using the forecast as it stood a day before each night. "Frost came" means the
thermometer fell to 2 °C or lower, the danger point for vegetables. The plain forecast rule is
the obvious alternative: alert only when the forecast itself says 2 °C or lower.

**The result.** Frost came on {tally['frost_nights']} of those nights. Pehra called
{tally['pehra_called']} of them, gave a heads-up on {tally['pehra_heads_up']}, and missed
{tally['pehra_missed']}. The plain forecast rule called {tally['plain_called']}. On the
{tally['clear_nights']} nights without frost Pehra raised {tally['false_alarms']} false
alarm; in its first run it raised {first['counts'].get('false_alarm', 0)}. Over every night of one
mild winter at two stations, which nobody picked for being cold,
{every_result} Both stories are told below.

## The headline night

On the night of {head['evening']} the forecast low for Fatehpur was {head['forecast_min']:.1f}.
Pehra's estimate, from {fatehpur['n']} nights of December 2024 alone, was
{head['estimate_mean']:.1f} ± {head['estimate_sd']:.1f}, and it would have called. The thermometer
read [{head['station_min']:.1f}]({head['source_url']}). The plain forecast rule would have stayed
quiet.

## 1. The 2026 nights

{_count_rows(reported['counts'], reported['baseline_counts'], first['counts'])}

{_night_rows(reported['nights'])}

"(learning)" marks a place with {learning_rule} and to a heads-up
unless the raw forecast is already within 2 °C of the danger point. Counting a place with one
or two measured nights as learning, and that spread, were added on 17 December 2026 after a
code review, after the result. They widened the spreads shown; any decision that differs from
the first run is in the table under "What the first run got wrong".

### Nights Pehra got wrong (not hidden)

{_night_rows(wrong) if wrong else 'None on this list.'}

### What the first run got wrong

The first full test was run on {first['run_on']}, when Fatehpur's daily readings were added.
It called frost on {first['counts'].get('false_alarm', 0)} nights when none came. On
{len(first['changed'])} of them, all at Fatehpur in January, the forecast itself expected
saturated air: fog. The thermometer stayed {first['changed_error_range'][0]:.1f} to
{first['changed_error_range'][1]:.1f} °C above Pehra's estimate. Fog blankets the ground and
stops the fall. December 2024, the only Fatehpur weather Pehra had seen, held no such night.

The fog rule was written after seeing these nights. When the forecast's humidity peaks above
{method['fog_starts_rh']:.0f}% the clear-night gap is scaled back, and at
{method['fog_full_rh']:.0f}% it is dropped. Both numbers were set by hand. Because the rule
came after the result, the lower false-alarm count is not an independent test of it. {same}
The first run is kept unchanged in `engine/data/first_run.json`.

{_changed_rows(first['changed'])}

## 2. Every night of one winter

Every night from {every['period']} at {' and '.join(p.capitalize() for p in every['places'])},
where NOAA's Global Summary of the Day has a daily minimum. Each night was judged with that
night's own reading left out of the calibration.

{_count_rows(every['counts'], every['baseline_counts'])}

This is one mild winter at two stations. It mostly measures whether Pehra stays quiet when it
should, and how many false alarms it raises. It is also where Pehra does worst on frost.

### Nights Pehra got wrong in this test

{_night_rows(every_wrong) if every_wrong else 'None.'}

## 3. Live

No live nights yet. This part fills in from the deployed system, using farmers' answers.

## What each place has taught Pehra

The gap is how far the local thermometer falls below the day-before forecast.

{chr(10).join(memory_lines)}

## Limits of this proof

- Fatehpur's memory is {fatehpur['n']} nights from one cold spell in one December. A different
  kind of winter weather can break it, as the fog nights of January 2026 did.
- The readings are those that newspapers and the Met Centre reported, which leans toward cold
  nights. Days with no reported reading are absent.
- Fatehpur has two thermometers, the Met Centre's and one at the agricultural research farm,
  which read {lower[0]:.1f} to {lower[-1]:.1f} °C lower on the {len(lower)} mornings that have
  both. Pehra is calibrated and scored on the Met Centre's. Where a
  report did not name the thermometer, the reading is used as the Met Centre's.
- When the forecast is itself already near freezing, a large gap overshoots. On the morning of
  {over['morning_of']} Pehra estimated {over['estimate_mean']:.1f} at
  {over['place_id'].capitalize()} where the thermometer read {over['station_min']:.1f}. The call
  was right; the number was not.
- The danger point of 2 °C and the calling bands were set by hand before the test.
- The calm-wind limit was changed from 7 to 10 km/h before any evaluation was run, because
  the forecast wind is at 10 m and FAO's 2 m/s limit is at crop height.
- A wrong cloud forecast produces a wrong call.
"""


SCOREBOARD_START = ("<!-- scoreboard: copied from docs/proof.md by "
                    "`uv run python -m pehra.calibrate`. Do not edit by hand. -->")
SCOREBOARD_END = "<!-- /scoreboard -->"


def scoreboard(proof_page: str) -> str:
    """The proof page's result and its count of outcomes, word for word, for the README."""
    result = re.search(r"\*\*The result\.\*\*.*?(?=\n\n)", proof_page, re.S)
    table = re.search(r"## 1\. The 2026 nights\n\n(\|.*?)(?=\n\n)", proof_page, re.S)
    if not result or not table:
        raise ValueError("docs/proof.md has no result paragraph or no count of outcomes")
    words = result.group(0).removesuffix(" Both stories are told below.")
    return f"{words}\n\n{table.group(1)}"


def with_scoreboard(readme: str, board: str) -> str:
    start, end = readme.find(SCOREBOARD_START), readme.find(SCOREBOARD_END)
    if start < 0 or end < start:
        raise ValueError("README.md has no scoreboard markers")
    return f"{readme[:start]}{SCOREBOARD_START}\n{board}\n{readme[end:]}"


def write_proof() -> None:
    proof = build_proof()
    target = REPO / "web" / "src" / "data" / "proof.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(proof, ensure_ascii=False, indent=1), encoding="utf-8",
                      newline="\n")
    page = render_markdown(proof)
    (REPO / "docs" / "proof.md").write_text(page, encoding="utf-8", newline="\n")
    readme = REPO / "README.md"
    readme.write_text(with_scoreboard(readme.read_text(encoding="utf-8"), scoreboard(page)),
                      encoding="utf-8", newline="\n")


if __name__ == "__main__":
    write_proof()
    print("wrote web/src/data/proof.json, docs/proof.md and the README's scoreboard")
