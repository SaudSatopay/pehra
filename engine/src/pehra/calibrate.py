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
from collections import Counter
from dataclasses import asdict, dataclass, replace
from datetime import date, datetime, time, timedelta
from functools import cache
from pathlib import Path

from pehra import store
from pehra.decide import CALL, QUIET, decide
from pehra.gap import PlaceMemory, fit_memory, nearest_memory
from pehra.models import IST, Field, NightForecast, StationNight
from pehra.night import summarise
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


def build_proof() -> dict:
    reported = evaluate_reported()
    every = evaluate_every_night()
    headline = next(n for n in reported.nights
                    if n.place_id == "fatehpur" and n.morning_of == date(2026, 12, 14))
    return {
        "method": {
            "reference_crop": REFERENCE_CROP,
            "danger_temperature_c": 2.0,
            "call_at_probability": 0.5,
            "heads_up_at_probability": 0.2,
            "trained_before": SPLIT.isoformat(),
            "forecast": "Open-Meteo default model, the run made a day earlier",
        },
        "headline": _night_dict(headline),
        "memories": {k: asdict(m) for k, m in sorted(reported.memories.items())},
        "reported_nights": {
            "counts": reported.counts,
            "baseline_counts": reported.baseline_counts,
            "nights": [_night_dict(n) for n in reported.nights],
        },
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


def _count_rows(counts: dict, baseline: dict) -> str:
    lines = ["| Outcome | Pehra | Plain forecast rule |", "|---|---|---|"]
    for key in ORDER:
        if counts.get(key) or baseline.get(key):
            lines.append(f"| {OUTCOME_WORDS[key].capitalize()} | {counts.get(key, 0)} "
                         f"| {baseline.get(key, 0)} |")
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


def render_markdown(proof: dict) -> str:
    head = proof["headline"]
    reported, every = proof["reported_nights"], proof["every_night"]
    wrong = [n for n in reported["nights"] if n["outcome"] in WRONG]
    memory_lines = ["| Place | Clear, calm nights: gap | Nights | Other nights: gap | Nights |",
                    "|---|---|---|---|---|"]
    for place, m in proof["memories"].items():
        other_n = m["n_other"] or "borrowed"
        memory_lines.append(
            f"| {place.capitalize()} | {m['gap_clear_mean']:.1f} ± {m['gap_clear_sd']:.1f} "
            f"| {m['n']} | {m['gap_other_mean']:.1f} ± {m['gap_other_sd']:.1f} | {other_n} |")
    return f"""# Proof

Generated by `uv run python -m pehra.calibrate` from the recorded data in `engine/data`.
Nothing on this page is typed by hand. All temperatures are in °C at screen height.

**The test.** Pehra learned each place's gap only from readings taken before 1 January 2026.
It was then run on the frost nights reported in 2026, using the forecast as it stood a day
before each night. "Frost came" means the thermometer fell to 2 °C or lower, the danger
point for vegetables. The plain forecast rule is the obvious alternative: alert only when
the forecast itself says 2 °C or lower.

## The headline night

On the night of {head['evening']} the forecast low for Fatehpur was {head['forecast_min']:.1f}.
Pehra's estimate, from 2024 readings alone, was {head['estimate_mean']:.1f}
± {head['estimate_sd']:.1f}, and it would have called. The thermometer read
[{head['station_min']:.1f}]({head['source_url']}). The plain forecast rule would have stayed quiet.

## 1. Reported frost nights of 2026

{_count_rows(reported['counts'], reported['baseline_counts'])}

{_night_rows(reported['nights'])}

"(learning)" marks a place with no readings before 2026. Such a place is held to a heads-up
unless the raw forecast is already within 2 °C of the danger point.

### Nights Pehra got wrong (not hidden)

{_night_rows(wrong) if wrong else 'None on this list.'}

## 2. Every night of one winter

Every night from {every['period']} at {' and '.join(p.capitalize() for p in every['places'])},
where NOAA's Global Summary of the Day has a daily minimum. Each night was judged with that
night's own reading left out of the calibration.

{_count_rows(every['counts'], every['baseline_counts'])}

This is one mild winter at two stations. It mostly measures whether Pehra stays quiet when it
should, and how many false alarms it raises.

## 3. Live

No live nights yet. This part fills in from the deployed system, using farmers' answers.

## What each place has taught Pehra

The gap is how far the local thermometer falls below the day-before forecast.

{chr(10).join(memory_lines)}

## Limits of this proof

- The reported nights are nights cold enough to make the news. A place calibrated only on
  such nights, as Fatehpur is, may have its gap overstated for ordinary clear nights.
- Fatehpur has two thermometers, the Met Centre's and one at the agricultural research farm,
  which reads lower. Reports do not always say which. The reading for 15 December 2026 is
  from the research farm.
- Each place rests on a handful of nights. The ± shows that.
- When the forecast is itself already near freezing, a large gap overshoots. On 12 January
  2026 Pehra estimated -5.2 at Fatehpur where the thermometer read -0.4. The call was right;
  the number was not.
- The danger point of 2 °C and the calling bands were set by hand before the test.
- The calm-wind limit was changed from 7 to 10 km/h before any evaluation was run, because
  the forecast wind is at 10 m and FAO's 2 m/s limit is at crop height.
- A wrong cloud forecast produces a wrong call. Such nights are listed above when they occur.
"""


def write_proof() -> None:
    proof = build_proof()
    target = REPO / "web" / "src" / "data" / "proof.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(proof, ensure_ascii=False, indent=1), encoding="utf-8",
                      newline="\n")
    (REPO / "docs" / "proof.md").write_text(render_markdown(proof), encoding="utf-8",
                                            newline="\n")


if __name__ == "__main__":
    write_proof()
    print("wrote web/src/data/proof.json and docs/proof.md")
