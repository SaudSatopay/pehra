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


def test_the_first_run_is_kept_beside_the_current_one():
    proof = calibrate.build_proof()
    first = proof["first_run"]
    assert first["run_on"] == "2026-12-17"
    assert first["counts"]["false_alarm"] == 5
    assert len(first["nights"]) == len(proof["reported_nights"]["nights"])
    changed = {(n["place_id"], n["morning_of"]) for n in first["changed"]}
    assert changed == {("fatehpur", "2026-01-06"), ("fatehpur", "2026-01-08"),
                       ("fatehpur", "2026-01-13"), ("fatehpur", "2026-01-14")}


def test_the_fog_rule_changed_no_call_on_a_night_frost_came():
    proof = calibrate.build_proof()
    before = {(n["place_id"], n["morning_of"]): n["state"] for n in proof["first_run"]["nights"]}
    for night in proof["reported_nights"]["nights"]:
        if night["station_min"] <= 2.0:
            assert before[(night["place_id"], night["morning_of"])] == night["state"], night
    assert proof["first_run"]["frost_calls_unchanged"] is True


def test_proof_says_plainly_that_the_fog_rule_came_after_the_first_run():
    text = calibrate.render_markdown(calibrate.build_proof())
    for phrase in ("What the first run got wrong", "after seeing", "not an independent test",
                   "set by hand"):
        assert phrase in text, phrase


def test_no_estimate_in_the_proof_is_typed_by_hand():
    proof = calibrate.build_proof()
    night = next(n for n in proof["reported_nights"]["nights"]
                 if n["place_id"] == "fatehpur" and n["morning_of"] == "2026-01-12")
    text = calibrate.render_markdown(proof)
    assert f"estimated {night['estimate_mean']:.1f}" in text
    assert proof["overshoot"] == {"place_id": "fatehpur", "morning_of": "2026-01-12",
                                  "estimate_mean": night["estimate_mean"],
                                  "station_min": night["station_min"]}


def test_proof_counts_frost_nights_and_calls_for_the_headline():
    proof = calibrate.build_proof()
    tally = proof["tally"]
    nights = proof["reported_nights"]["nights"]
    frost = [n for n in nights if n["station_min"] <= 2.0]
    assert tally["nights"] == len(nights)
    assert tally["frost_nights"] == len(frost)
    assert tally["pehra_called"] == sum(n["state"] == "CALL" for n in frost)
    assert tally["plain_called"] == sum(n["baseline_state"] == "CALL" for n in frost)
    assert tally["pehra_called"] > tally["plain_called"]


def test_the_proof_names_every_place_it_mentions_in_both_languages():
    proof = calibrate.build_proof()
    mentioned = {n["place_id"] for part in ("reported_nights", "every_night") for n in proof[part]["nights"]}
    mentioned |= set(proof["memories"])
    for place_id in mentioned:
        names = proof["places"][place_id]
        assert names["name_en"] and names["name_hi"]


def test_the_proof_page_is_what_the_data_gives_today():
    written = (calibrate.REPO / "docs" / "proof.md").read_text(encoding="utf-8")
    assert written == calibrate.render_markdown(calibrate.build_proof())


def test_the_readme_scoreboard_is_copied_from_the_proof_page():
    proof_page = (calibrate.REPO / "docs" / "proof.md").read_text(encoding="utf-8")
    board = calibrate.scoreboard(proof_page)
    assert "| Outcome | Pehra |" in board and "**The result.**" in board
    assert "below" not in board  # the README has no "below" for it
    readme = (calibrate.REPO / "README.md").read_text(encoding="utf-8")
    assert calibrate.with_scoreboard(readme, board) == readme
    assert board in readme


def test_the_result_gives_the_harder_test_beside_the_easier_one():
    # The reported nights were picked by newspapers for being cold. The every-night test was
    # picked by nobody, and Pehra does worse there; the headline must say both.
    proof = calibrate.build_proof()
    every = proof["every_night"]["counts"]
    frost = every.get("hit", 0) + every.get("heads_up_frost", 0) + every.get("miss", 0)
    board = calibrate.scoreboard(calibrate.render_markdown(proof))
    assert (f"frost came on {frost} nights: Pehra called {every.get('hit', 0)}, gave a heads-up "
            f"on {every.get('heads_up_frost', 0)} and missed {every.get('miss', 0)}") in board


def test_the_every_night_test_lists_its_wrong_nights():
    proof = calibrate.build_proof()
    text = calibrate.render_markdown(proof)
    part = text.split("## 2. Every night of one winter", 1)[1].split("## 3.", 1)[0]
    wrong = [n for n in proof["every_night"]["nights"] if n["outcome"] in calibrate.WRONG]
    assert wrong
    for n in wrong:
        assert f"| {n['morning_of']} | {n['place_id'].capitalize()} |" in part


def test_learning_is_explained_as_too_few_measured_nights():
    text = calibrate.render_markdown(calibrate.build_proof())
    assert "fewer than 3 clear, calm nights" in text
    assert "after the result" in text.split("fewer than 3 clear, calm nights", 1)[1][:600]
