"""What the live watch needs from the engine: a live forecast parser, each place's
memory as plain records, and a recorded night packed for a practice run."""

import json
from datetime import date, datetime, time

from pehra import live, store
from pehra.decide import CALL, decide
from pehra.gap import PlaceMemory
from pehra.models import IST, Field, Place
from pehra.night import window_min
from pehra.openmeteo import parse_forecast, parse_previous_runs


def _plain_payload() -> dict:
    """A live forecast names its hours plainly; the archive of old runs adds a suffix."""
    recorded = store.load_recorded("fatehpur", date(2026, 12, 13))
    hourly = {"time": recorded["hourly"]["time"]}
    for name, series in recorded["hourly"].items():
        if name.endswith("_previous_day1"):
            hourly[name.removesuffix("_previous_day1")] = series
    return {"utc_offset_seconds": recorded["utc_offset_seconds"], "hourly": hourly}


def test_live_forecast_reads_plain_hour_names():
    fetched = datetime(2026, 12, 13, 16, 30, tzinfo=IST)
    forecast = parse_forecast(_plain_payload(), "fatehpur", date(2026, 12, 13), fetched)
    recorded = parse_previous_runs(store.load_recorded("fatehpur", date(2026, 12, 13)),
                                   "fatehpur", date(2026, 12, 13))
    assert forecast.issued_at == fetched
    assert forecast.source == "open-meteo forecast"
    assert window_min(forecast) == window_min(recorded) == 7.9


def test_every_measured_place_has_a_memory_record():
    records = {r["place_id"]: r for r in live.memory_records()}
    assert {"churu", "fatehpur", "hisar", "narnaul", "sikar"} <= set(records)
    churu = records["churu"]
    # The proof holds back 2026; the live watch learns from every reading in hand.
    assert churu["n"] >= 42 and churu["n_other"] >= 47
    assert churu["name_en"] == "Churu" and churu["name_hi"] == "चूरू"
    json.dumps(records)  # plain data: it has to travel to a database


def test_a_memory_record_turns_back_into_a_memory():
    record = next(r for r in live.memory_records() if r["place_id"] == "fatehpur")
    memory = live.memory_from(record)
    assert isinstance(memory, PlaceMemory)
    assert memory.n == record["n"] >= 9
    assert memory.gap_clear_mean == record["gap_clear_mean"]
    assert (memory.lat, memory.lon) == (record["lat"], record["lon"])


def test_practice_bundle_carries_what_the_evening_knew():
    bundle = live.practice_bundle("fatehpur-2026-12-13")
    json.dumps(bundle)
    night, place = bundle["night"], Place(**bundle["place"])
    evening = date.fromisoformat(night["evening"])
    now = datetime.combine(evening, time(16, 30), IST)
    forecast = parse_previous_runs(bundle["payload"], place.id, evening)
    field = Field(id="practice", name=night["farmer"], lat=place.lat, lon=place.lon,
                  crop=night["crop"], sown=night["sown"])
    decision = decide(forecast, field, live.memory_from(bundle["memory"]), now, place=place)
    assert decision.state == CALL
    assert decision.probability == 0.616
    assert bundle["reading"]["minimum_c"] == 0.1
    assert night["label"] == "RECORDED"


def test_practice_bundle_refuses_a_hindsight_night():
    """A practice run replays what Pehra could have known. A hindsight night has no such forecast."""
    hindsight = next(n.id for n in store.load_nights() if n.label == "HINDSIGHT")
    try:
        live.practice_bundle(hindsight)
    except ValueError as error:
        assert "day-before forecast" in str(error)
    else:
        raise AssertionError("a hindsight night was packed for practice")


def test_the_evening_message_depends_on_the_state_and_on_last_night():
    from pehra.decide import HEADS_UP, QUIET, STALE
    from pehra.words import evening_kind

    assert evening_kind(CALL) == "call"
    assert evening_kind(CALL, called_yesterday=True) == "repeat"
    assert evening_kind(HEADS_UP, called_yesterday=True) == "heads_up"
    assert evening_kind(QUIET) is None and evening_kind(STALE) is None


def test_memory_can_be_cut_off_at_a_date_to_match_the_proof():
    """Up to the end of 2025 the records are the ones the proof was tested with."""
    records = {r["place_id"]: r for r in live.memory_records(until=date(2025, 12, 31))}
    assert (records["churu"]["n"], records["churu"]["n_other"]) == (42, 47)
    assert (records["fatehpur"]["n"], records["fatehpur"]["gap_clear_mean"]) == (9, 6.44)
    everything = {r["place_id"]: r for r in live.memory_records()}
    assert everything["fatehpur"]["n"] > 9
