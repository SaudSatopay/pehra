"""Task 6: the out-of-time test, the every-night test and the proof file."""

from datetime import date

from pehra import calibrate
from pehra.verdict import classify, frost_observed

SPLIT = date(2026, 1, 1)


def test_frost_observed_rule():
    assert frost_observed(2.0, 2.0) is True
    assert frost_observed(2.1, 2.0) is False
    assert frost_observed(-0.4, 2.0) is True
    assert frost_observed(None, 2.0) is None


def test_classify():
    assert classify("CALL", True) == "hit"
    assert classify("CALL", False) == "false_alarm"
    assert classify("QUIET", True) == "miss"
    assert classify("QUIET", False) == "correct_quiet"
    assert classify("HEADS_UP", True) == "heads_up_frost"
    assert classify("HEADS_UP", False) == "heads_up_clear"
    assert classify("CALL", None) == "unknown"
    assert classify("STALE", True) == "not_scored"


def test_train_2024_test_2026():
    evaluation = calibrate.evaluate_reported(SPLIT)
    assert evaluation.trained_on and all(m < SPLIT for m in evaluation.trained_on)
    assert evaluation.nights and all(n.morning_of >= SPLIT for n in evaluation.nights)
    mornings = {(n.place_id, n.morning_of) for n in evaluation.nights}
    assert ("fatehpur", date(2026, 12, 14)) in mornings


def test_headline_night_is_called_from_2024_knowledge_alone():
    evaluation = calibrate.evaluate_reported(SPLIT)
    night = next(n for n in evaluation.nights
                 if n.place_id == "fatehpur" and n.morning_of == date(2026, 12, 14))
    assert night.state == "CALL" and night.outcome == "hit"
    assert night.station_min == 0.1
    assert abs(night.forecast_min - 7.9) <= 0.3
    assert night.baseline_outcome == "miss"  # a plain "forecast below 2 C" rule stays silent


def test_every_test_night_is_counted_exactly_once():
    evaluation = calibrate.evaluate_reported(SPLIT)
    assert sum(evaluation.counts.values()) == len(evaluation.nights)
    assert sum(evaluation.baseline_counts.values()) == len(evaluation.nights)


def test_wrong_nights_are_listed_not_hidden():
    evaluation = calibrate.evaluate_reported(SPLIT)
    wrong = {"miss", "false_alarm", "heads_up_frost"}
    listed = {(n.place_id, n.morning_of) for n in calibrate.wrong_nights(evaluation)}
    assert listed == {(n.place_id, n.morning_of) for n in evaluation.nights if n.outcome in wrong}


def test_every_night_backtest_counts_all_outcomes():
    evaluation = calibrate.evaluate_every_night(("churu", "hisar"))
    assert len(evaluation.nights) >= 150
    assert sum(evaluation.counts.values()) == len(evaluation.nights)
    assert set(evaluation.counts) <= {"hit", "miss", "false_alarm", "correct_quiet",
                                      "heads_up_frost", "heads_up_clear", "unknown", "not_scored"}


def test_every_night_backtest_never_sees_its_own_answer():
    # Leave-one-out: shifting one night's reading must not change that night's own estimate.
    base = calibrate.evaluate_every_night(("churu",))
    target = base.nights[10]
    shifted = calibrate.evaluate_every_night(
        ("churu",), tamper={("churu", target.morning_of): target.station_min - 15.0})
    again = next(n for n in shifted.nights if n.morning_of == target.morning_of)
    assert again.estimate_mean == target.estimate_mean


def test_scoreboard_parts_are_separate():
    proof = calibrate.build_proof()
    assert {"reported_nights", "every_night", "live"} <= set(proof)
    reported = {(n["place_id"], n["morning_of"]) for n in proof["reported_nights"]["nights"]}
    every = {(n["place_id"], n["morning_of"]) for n in proof["every_night"]["nights"]}
    assert reported and every and not (reported & every)
    assert proof["live"]["nights"] == []


def test_proof_headline_comes_from_the_evaluation():
    proof = calibrate.build_proof()
    head = proof["headline"]
    assert head["place_id"] == "fatehpur" and head["morning_of"] == "2026-12-14"
    assert head["station_min"] == 0.1 and head["state"] == "CALL"


def test_proof_markdown_states_its_limits():
    text = calibrate.render_markdown(calibrate.build_proof())
    for phrase in ("one mild winter", "two stations", "not hidden", "research farm"):
        assert phrase in text, phrase
