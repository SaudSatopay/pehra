"""Replay bundles: one real night each, exactly as the engine judges it.

Run:  uv run python -m pehra.replay   (writes web/src/data/replay/*.json)

A replay never knows more than Pehra could have known. A 2026 night is judged
with readings from before 2026, the same rule as the proof. An earlier night is
judged with readings up to that evening.
"""

from __future__ import annotations

import json
from dataclasses import asdict
from datetime import date, datetime, time, timedelta
from pathlib import Path

from pehra import store
from pehra.advice import advice_for_decision
from pehra.calibrate import DAILY_PLACES, SPLIT, _pairs
from pehra.decide import CALL, HEADS_UP, QUIET, Decision, decide
from pehra.gap import PlaceMemory, fit_memory, nearest_memory
from pehra.models import IST, Field, NightForecast, Place, ReplayNight
from pehra.openmeteo import parse_analysis, parse_previous_runs
from pehra.thresholds import threshold_for
from pehra.verdict import classify, frost_observed
from pehra.words import message

REPO = Path(__file__).resolve().parents[3]
SHOW_FROM, SHOW_UNTIL = time(16, 0), time(9, 0)
CALL_TIME = "17:30"
OPEN_METEO = "https://open-meteo.com/"


def knowledge_until(evening: date) -> date:
    """The last morning whose reading a replay of `evening` is allowed to know."""
    return SPLIT - timedelta(days=1) if evening >= SPLIT else evening


def memory_for(place: Place, evening: date) -> PlaceMemory:
    until = knowledge_until(evening)
    rows = store.load_stations() + [r for p in DAILY_PLACES for r in store.load_daily(p)]
    memories = fit_memory(_pairs([r for r in rows if r.morning_of <= until]), store.load_places())
    return memories.get(place.id) or nearest_memory(place.lat, place.lon, memories)


def _load(night: ReplayNight) -> tuple[NightForecast | None, NightForecast]:
    """(day-before forecast or None, later analysis) for the night."""
    if night.label == "HINDSIGHT":
        payload = store.load_recorded(night.place_id, night.evening, api="archive")
        return None, parse_analysis(payload, night.place_id, night.evening)
    payload = store.load_recorded(night.place_id, night.evening)
    return (parse_previous_runs(payload, night.place_id, night.evening),
            parse_analysis(payload, night.place_id, night.evening))


def _curve(basis: NightForecast, decision: Decision) -> dict[datetime, tuple[float, float, float]]:
    """Pehra's estimate hour by hour: the forecast curve, pulled down as the night cools."""
    if decision.estimate is None:
        return {}
    temps = [(h.time, h.t2m) for h in basis.hours if h.t2m is not None]
    evening_six = datetime.combine(basis.evening, time(18, 0), IST)
    reference = max((t for when, t in temps if when <= evening_six), default=temps[0][1])
    drop = reference - decision.estimate.forecast_min
    curve = {}
    for when, value in temps:
        share = 0.0
        if drop > 0 and when >= evening_six:
            share = max(0.0, min(1.0, (reference - value) / drop))
        centre = value - decision.estimate.gap_used * share
        spread = decision.estimate.sd * max(share, 0.25)
        curve[when] = (round(centre, 2), round(centre - spread, 2), round(centre + spread, 2))
    return curve


def _first_run_for(place_id: str, morning: date, state_now: str) -> dict | None:
    """What the first full test decided for this night, if it decided differently."""
    record = json.loads((store.DATA_DIR / "first_run.json").read_text(encoding="utf-8"))
    for night in record["nights"]:
        if (night["place_id"], night["morning_of"]) == (place_id, morning.isoformat()):
            if night["state"] != state_now:
                return {"run_on": record["run_on"], "state": night["state"],
                        "estimate_mean": night["estimate_mean"], "outcome": night["outcome"]}
    return None


def build_replay(night_id: str) -> dict:
    night = next(n for n in store.load_nights() if n.id == night_id)
    place = store.load_places()[night.place_id]
    forecast, analysis = _load(night)
    basis = forecast or analysis  # what the decision is made from
    field = Field(id=night.id, name=night.farmer, lat=place.lat, lon=place.lon,
                  crop=night.crop, sown=night.sown)
    memory = memory_for(place, night.evening)
    now = datetime.combine(night.evening, time(16, 30), IST)
    decision = decide(basis, field, memory, now, place=place, hindsight=forecast is None)
    threshold = threshold_for(field, night.evening)

    morning = night.evening + timedelta(days=1)
    reading = next((r for r in store.load_stations()
                    if r.place_id == place.id and r.morning_of == morning), None)
    outcome = classify(decision.state,
                       frost_observed(reading.minimum_c if reading else None, threshold))

    curve = _curve(basis, decision)
    start = datetime.combine(night.evening, SHOW_FROM, IST)
    end = datetime.combine(morning, SHOW_UNTIL, IST)
    by_time = {h.time: h for h in analysis.hours}
    hours = []
    for hour in basis.hours:
        if not (start <= hour.time <= end):
            continue
        estimate, low, high = curve.get(hour.time, (None, None, None))
        seen = by_time.get(hour.time)
        hours.append({
            "time": hour.time.isoformat(),
            "forecast": hour.t2m if forecast is not None else None,
            "analysis": seen.t2m if seen else None,
            "estimate": estimate, "low": low, "high": high,
            "cloud": hour.cloud, "wind": hour.wind_kmh, "rh": hour.rh,
        })

    advice = advice_for_decision(decision, field, night.evening)
    kind = {CALL: "call", HEADS_UP: "heads_up"}.get(decision.state)
    spoken = None
    if kind:
        hindi = message(kind, "hi", field=field, decision=decision, advice=advice)
        english = message(kind, "en", field=field, decision=decision, advice=advice)
        spoken = {"kind": kind, "hi": hindi.text, "en": english.text, "ssml": hindi.ssml,
                  "audio": f"audio/replay/{night.id}.mp3"}

    raw_min = decision.estimate.forecast_min if decision.estimate else None
    return {
        "first_run": _first_run_for(place.id, morning, decision.state),
        "id": night.id,
        "label": night.label,
        "evening": night.evening.isoformat(),
        "morning": morning.isoformat(),
        "place": asdict(place),
        "crop": night.crop,
        "farmer": {"name": night.farmer, "name_en": night.farmer_en, "simulated": True},
        "story": {"en": night.story_en, "hi": night.story_hi, "url": night.story_url},
        "knowledge": {"until": knowledge_until(night.evening).isoformat(), "nights": memory.n,
                      "learning": memory.n == 0},
        "hours": hours,
        "decision": {
            "state": decision.state,
            "probability": decision.probability,
            "threshold": threshold,
            "call_time": CALL_TIME if decision.state == CALL else None,
            "stage": decision.stage,
            "learning": decision.learning,
            "estimate": asdict(decision.estimate) if decision.estimate else None,
            "summary": ({"mean_cloud": decision.summary.mean_cloud,
                         "mean_wind": decision.summary.mean_wind,
                         "rh_evening": decision.summary.rh_evening,
                         "rh_peak": decision.summary.rh_peak,
                         "min_time": decision.summary.min_time.isoformat()}
                        if decision.summary else None),
            "trace": [asdict(line) for line in decision.trace],
        },
        "plain_forecast_rule": (None if raw_min is None or threshold is None
                                else (CALL if raw_min <= threshold else QUIET)),
        "advice": advice,
        "message": spoken,
        "station": ({"value": reading.minimum_c, "morning_of": reading.morning_of.isoformat(),
                     "series": reading.series, "source_url": reading.source_url,
                     "others": [{"value": o.minimum_c, "series": o.series,
                                 "source_url": o.source_url}
                                for o in store.load_other_thermometers(place.id, morning)]}
                    if reading else None),
        "outcome": outcome,
        "sources": [u for u in (reading.source_url if reading else "", night.story_url,
                                OPEN_METEO) if u],
    }


def build_index() -> list[dict]:
    index = []
    for night in store.load_nights():
        bundle = build_replay(night.id)
        index.append({
            "id": night.id,
            "place_en": bundle["place"]["name_en"],
            "place_hi": bundle["place"]["name_hi"],
            "evening": bundle["evening"],
            "label": bundle["label"],
            "crop": night.crop,
            "state": bundle["decision"]["state"],
            "outcome": bundle["outcome"],
            "story_en": night.story_en,
            "story_hi": night.story_hi,
        })
    return index


def places_for_web() -> list[dict]:
    """Every place Pehra knows, west to east: the villages a helper can pick at enrolment."""
    return [{"id": pid, "name_en": place.name_en, "name_hi": place.name_hi,
             "lat": place.lat, "lon": place.lon}
            for pid, place in sorted(store.load_places().items(), key=lambda item: item[1].lon)]


def write_replays() -> None:
    target = REPO / "web" / "src" / "data" / "replay"
    target.mkdir(parents=True, exist_ok=True)
    nights = store.load_nights()
    keep = {f"{night.id}.json" for night in nights} | {"index.json"}
    for old in target.glob("*.json"):  # the site bundles every file here
        if old.name not in keep:
            old.unlink()
    for night in nights:
        (target / f"{night.id}.json").write_text(
            json.dumps(build_replay(night.id), ensure_ascii=False, indent=1),
            encoding="utf-8", newline="\n")
    (target / "index.json").write_text(
        json.dumps(build_index(), ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    (target.parent / "places.json").write_text(
        json.dumps(places_for_web(), ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    write_replays()
    print("wrote", len(store.load_nights()), "replay bundles")
