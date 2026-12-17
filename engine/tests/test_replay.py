"""Task 7: the bundles the web app replays. They must say exactly what the engine says."""

import json
import re
from datetime import date, datetime, time

from pehra import replay, store
from pehra.decide import decide
from pehra.models import IST, Field
from pehra.openmeteo import parse_previous_runs

IDS = [n.id for n in store.load_nights()]


def test_all_nights_build_and_serialise():
    assert len(IDS) == 8
    for night_id in IDS:
        bundle = replay.build_replay(night_id)
        json.dumps(bundle, ensure_ascii=False)
        assert bundle["id"] == night_id
        assert bundle["label"] in ("RECORDED", "HINDSIGHT")
        assert bundle["farmer"]["simulated"] is True
        assert len(bundle["hours"]) >= 16


def test_bundle_matches_engine():
    bundle = replay.build_replay("fatehpur-2026-12-13")
    evening = date(2026, 12, 13)
    forecast = parse_previous_runs(store.load_recorded("fatehpur", evening), "fatehpur", evening)
    place = store.load_places()["fatehpur"]
    field = Field(id="fatehpur-2026-12-13", name="रामलाल", lat=place.lat, lon=place.lon,
                  crop="vegetable")
    memory = replay.memory_for(place, evening)
    decision = decide(forecast, field, memory, datetime.combine(evening, time(16, 30), IST),
                      place=place)
    assert bundle["decision"]["state"] == decision.state == "CALL"
    assert bundle["decision"]["probability"] == decision.probability
    assert bundle["decision"]["estimate"]["mean"] == decision.estimate.mean
    assert [t["rule"] for t in bundle["decision"]["trace"]] == [t.rule for t in decision.trace]


def test_replay_of_a_2026_night_knows_nothing_from_2026():
    place = store.load_places()["fatehpur"]
    memory = replay.memory_for(place, date(2026, 12, 13))
    assert memory.n == 9  # the clear, still nights of December 2024, nothing later
    assert replay.build_replay("fatehpur-2026-12-13")["knowledge"]["until"] == "2025-12-31"


def test_replay_of_a_2024_night_knows_only_earlier_mornings():
    place = store.load_places()["fatehpur"]
    memory = replay.memory_for(place, date(2024, 12, 14))
    assert memory.n == 4  # the mornings of 10, 12, 13 and 14 December 2024


def test_estimate_curve_bottoms_out_at_the_estimate():
    bundle = replay.build_replay("fatehpur-2026-12-13")
    lows = [h["estimate"] for h in bundle["hours"] if h["estimate"] is not None]
    assert abs(min(lows) - bundle["decision"]["estimate"]["mean"]) <= 0.05
    assert all(h["low"] <= h["estimate"] <= h["high"] for h in bundle["hours"]
               if h["estimate"] is not None)


def test_thermometer_and_outcome_are_attached():
    bundle = replay.build_replay("fatehpur-2026-12-13")
    assert bundle["station"]["value"] == 0.1 and bundle["station"]["source_url"].startswith("https")
    assert bundle["outcome"] == "hit"


def test_a_second_thermometer_is_shown_beside_the_reference_never_instead_of_it():
    bundle = replay.build_replay("fatehpur-2026-12-13")
    assert bundle["station"]["series"] == "met-centre"
    assert [(o["series"], o["value"]) for o in bundle["station"]["others"]] == [("research-farm", -0.5)]


def test_wrong_nights_are_among_the_chapters():
    outcomes = {night_id: replay.build_replay(night_id)["outcome"] for night_id in IDS}
    assert outcomes["fatehpur-2026-12-15"] == "false_alarm"
    assert outcomes["sikar-2026-01-10"] == "heads_up_frost"


def test_hindsight_night_is_labelled():
    bundle = replay.build_replay("jalandhar-2023-01-16")
    assert bundle["label"] == "HINDSIGHT"
    assert all(h["forecast"] is None for h in bundle["hours"])
    assert any(h["analysis"] is not None for h in bundle["hours"])
    assert bundle["station"] is None and bundle["outcome"] == "unknown"


def test_called_night_carries_its_message_in_both_languages():
    bundle = replay.build_replay("fatehpur-2026-12-13")
    assert "पाला" in bundle["message"]["hi"] and "Frost" in bundle["message"]["en"]
    assert bundle["message"]["ssml"].startswith("<speak>")
    assert bundle["advice"] == ["water_evening", "cover_nursery", "no_hoeing"]


def test_quiet_night_has_no_message():
    bundle = replay.build_replay("fatehpur-2026-12-12")
    assert bundle["decision"]["state"] == "QUIET"
    assert bundle["message"] is None and bundle["advice"] == []
    assert bundle["station"]["value"] == 7.3 and bundle["outcome"] == "correct_quiet"


def test_index_lists_every_night_in_order():
    index = replay.build_index()
    assert [entry["id"] for entry in index] == IDS
    assert all({"id", "place_en", "place_hi", "evening", "label", "state", "outcome"} <= set(e)
               for e in index)


def test_the_fog_night_shows_what_the_first_run_decided():
    bundle = replay.build_replay("fatehpur-2026-01-07")
    assert bundle["first_run"]["state"] == "CALL" and bundle["first_run"]["outcome"] == "false_alarm"
    assert bundle["decision"]["state"] == "HEADS_UP" and bundle["outcome"] == "heads_up_clear"
    assert bundle["decision"]["summary"]["rh_peak"] >= 97
    assert "fog" in bundle["decision"]["trace"][0]["en"].lower()


def test_a_night_the_fog_rule_left_alone_carries_no_first_run_note():
    assert replay.build_replay("fatehpur-2026-12-13")["first_run"] is None


def test_no_trace_line_prints_minus_zero():
    for night_id in IDS:
        for line in replay.build_replay(night_id)["decision"]["trace"]:
            for text in (line["en"], line["hi"]):
                assert not re.search(r"-0(?![.\d])", text), (night_id, text)


def test_every_farmer_has_a_name_in_both_scripts():
    for night_id in IDS:
        farmer = replay.build_replay(night_id)["farmer"]
        assert farmer["name_en"].isascii() and farmer["name_en"]
        assert re.search(r"[\u0900-\u097F]", farmer["name"])


def _gap_line(night_id: str) -> dict:
    trace = replay.build_replay(night_id)["decision"]["trace"]
    return next(line for line in trace if line["rule"] == "gap")


def test_a_fog_night_says_its_gap_is_borrowed_from_other_places():
    line = _gap_line("fatehpur-2026-01-07")
    assert "9 nights" not in line["en"] and "9 रातें" not in line["hi"]
    assert "other measured places" in line["en"]
    assert "दूसरी नापी हुई जगहों" in line["hi"]


def test_a_clear_night_counts_the_places_own_clear_nights():
    line = _gap_line("fatehpur-2026-12-13")
    assert "9 clear, calm nights measured" in line["en"]
    assert "9 साफ़, शांत रातें नापी गईं" in line["hi"]


def test_places_for_web_lists_every_place_with_its_coordinates():
    from pehra.replay import places_for_web

    places = places_for_web()
    assert {p["id"] for p in places} == set(store.load_places())
    assert [p["lon"] for p in places] == sorted(p["lon"] for p in places)
    fatehpur = next(p for p in places if p["id"] == "fatehpur")
    assert fatehpur == {"id": "fatehpur", "name_en": "Fatehpur, Sikar", "name_hi": "फतेहपुर, सीकर",
                        "lat": 27.99, "lon": 74.96}


def test_the_site_holds_exactly_the_nights_the_index_lists():
    # The site bundles every file in web/src/data/replay; a night dropped from the list must
    # not linger there with numbers from an older engine.
    folder = replay.REPO / "web" / "src" / "data" / "replay"
    listed = {entry["id"] for entry in json.loads((folder / "index.json").read_text(encoding="utf-8"))}
    held = {path.stem for path in folder.glob("*.json")} - {"index"}
    assert held == listed


def test_the_replays_on_the_site_are_what_the_engine_gives_today():
    # Like the proof page, the replays are generated: a change to the engine or its words
    # must be followed by `uv run python -m pehra.replay`, or the site shows old numbers.
    folder = replay.REPO / "web" / "src" / "data" / "replay"
    for night in replay.store.load_nights():
        held = (folder / f"{night.id}.json").read_text(encoding="utf-8")
        assert held == json.dumps(replay.build_replay(night.id), ensure_ascii=False, indent=1), night.id
    index = (folder / "index.json").read_text(encoding="utf-8")
    assert index == json.dumps(replay.build_index(), ensure_ascii=False, indent=1)


def test_a_night_judged_in_hindsight_says_what_it_was_judged_from():
    # No forecast is archived for it: the decision is made from the later analysis, and no
    # place had been measured yet. The explanation must not claim a forecast or a measurement.
    hindsight = [n for n in store.load_nights() if n.label == "HINDSIGHT"]
    assert hindsight
    for night in hindsight:
        bundle = replay.build_replay(night.id)
        lines = " ".join(line["en"] for line in bundle["decision"]["trace"])
        lines_hi = " ".join(line["hi"] for line in bundle["decision"]["trace"])
        assert "weather forecast says" not in lines
        assert "later analysis" in lines and "बाद का विश्लेषण" in lines_hi
        assert "average of measured places" not in lines
        assert "starting assumption" in lines
