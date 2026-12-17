"""Task 4: the decision. Pure code, every number explained."""

from datetime import date, datetime, timedelta

import pytest

from pehra import store
from pehra.decide import band, decide
from pehra.gap import PlaceMemory, fit_memory, prior_memory
from pehra.models import IST, Field
from pehra.openmeteo import parse_previous_runs
from pehra.thresholds import threshold_for
from test_night import make_night

VEG = Field(id="f1", name="रामलाल", lat=27.99, lon=74.96, crop="vegetable")
NO_GAP = PlaceMemory("flat", 28.0, 75.0, 0.0, 1.0, 6, gap_other_mean=0.0)
FATEHPUR_LIKE = PlaceMemory("fatehpur", 27.99, 74.96, 8.0, 1.5, 6,
                            gap_other_mean=2.0, gap_other_sd=1.2, n_other=5)
NEW_PLACE = prior_memory({"a": PlaceMemory("a", 0, 0, 8.0, 1.0, 3),
                          "b": PlaceMemory("b", 0, 0, 1.0, 1.0, 3)})


def night_with_min(low, **sky):
    temps = [low + 6 - 0.5 * i for i in range(12)] + [low] * 4
    return make_night(temps=temps, **sky)


def watch_time(night):
    return datetime.combine(night.evening, datetime.min.time(), IST) + timedelta(hours=16, minutes=30)


def recorded(place, evening):
    return parse_previous_runs(store.load_recorded(place, evening), place, evening)


def memory_from_2024():
    places = store.load_places()
    pairs = [
        (recorded(r.place_id, r.morning_of - timedelta(days=1)), r)
        for r in store.load_stations()
        if r.place_id == "fatehpur" and r.morning_of.year == 2024
    ]
    return fit_memory(pairs, places)["fatehpur"]


def test_fatehpur_2026_12_13_is_a_call():
    night = recorded("fatehpur", date(2026, 12, 13))
    decision = decide(night, VEG, memory_from_2024(), watch_time(night))
    assert decision.state == "CALL"
    assert abs(decision.estimate.mean - 0.1) <= 1.5  # the station read 0.1


def test_mild_night_is_quiet():
    night = recorded("fatehpur", date(2026, 12, 11))
    assert decide(night, VEG, memory_from_2024(), watch_time(night)).state == "QUIET"


def test_stale_forecast_gives_no_estimate():
    night = night_with_min(1.0)
    late = night.issued_at + timedelta(hours=13)
    decision = decide(night, VEG, FATEHPUR_LIKE, late)
    assert decision.state == "STALE"
    assert decision.estimate is None and decision.probability is None


def test_missing_forecast_is_stale():
    now = datetime(2026, 12, 13, 16, 30, tzinfo=IST)
    assert decide(None, VEG, FATEHPUR_LIKE, now).state == "STALE"


def test_too_few_hours_is_stale():
    night = make_night(hours=5)
    assert decide(night, VEG, FATEHPUR_LIKE, watch_time(night)).state == "STALE"


def test_new_place_is_marked_learning():
    night = night_with_min(6.0)
    decision = decide(night, VEG, NEW_PLACE, watch_time(night))
    assert decision.learning is True
    assert decision.state in ("HEADS_UP", "QUIET")


def test_new_place_can_call_when_forecast_is_near_threshold():
    night = night_with_min(3.5)
    assert decide(night, VEG, NEW_PLACE, watch_time(night)).state == "CALL"


def test_a_place_with_one_or_two_measured_nights_is_still_learning():
    # Two agreeing nights would otherwise give a spread narrower than one night's, and a
    # confident call from almost nothing.
    for n in (1, 2):
        thin = PlaceMemory("thin", 27.99, 74.96, 8.0, 1.0, n)
        night = night_with_min(6.0)
        decision = decide(night, VEG, thin, watch_time(night))
        assert decision.learning is True, n
        assert decision.state in ("HEADS_UP", "QUIET"), n
        assert decision.estimate.sd >= 2.0, n
        assert f"{n} clear, calm night" in decision.trace[2].en


def test_a_learning_place_is_held_loosely_on_any_night():
    night = night_with_min(6.0, cloud=60.0, wind=14.0)
    decision = decide(night, VEG, NEW_PLACE, watch_time(night))
    assert decision.learning is True
    assert decision.estimate.sd >= 2.0


def test_known_place_is_not_marked_learning():
    night = night_with_min(6.0)
    assert decide(night, VEG, FATEHPUR_LIKE, watch_time(night)).learning is False


def test_gap_is_not_applied_twice():
    night = night_with_min(2.0)
    decision = decide(night, VEG, NO_GAP, watch_time(night))
    assert decision.estimate.mean == pytest.approx(2.0)
    assert decision.estimate.gap_used == pytest.approx(0.0)


def test_cloudy_night_uses_the_places_other_night_gap():
    night = night_with_min(7.0, cloud=90.0)
    decision = decide(night, VEG, FATEHPUR_LIKE, watch_time(night))
    assert decision.estimate.gap_used == pytest.approx(2.0)  # not the clear-night 8.0
    assert decision.estimate.sd == pytest.approx(1.2)
    assert decision.state == "QUIET"


def test_uncertainty_is_the_gap_spread_and_is_not_counted_twice():
    # The gap was measured against day-before forecasts, so its spread already
    # contains the forecast's own error.
    night = night_with_min(7.0)
    assert decide(night, VEG, FATEHPUR_LIKE, watch_time(night)).estimate.sd == pytest.approx(1.5)


def test_recorded_night_needs_no_ensemble():
    night = night_with_min(7.0)
    assert night.member_minima == ()
    assert decide(night, VEG, FATEHPUR_LIKE, watch_time(night)).estimate.sd > 0


def test_ensemble_spread_widens_uncertainty():
    night = night_with_min(7.0)
    spread = type(night)(night.place_id, night.evening, night.issued_at, night.hours,
                         member_minima=(3.0, 5.0, 7.0, 9.0, 11.0))
    now = watch_time(night)
    assert decide(spread, VEG, FATEHPUR_LIKE, now).estimate.sd > \
        decide(night, VEG, FATEHPUR_LIKE, now).estimate.sd


def test_low_lying_field_is_colder():
    night = night_with_min(7.0)
    low = Field(id="f2", name="x", lat=0, lon=0, crop="vegetable", low_lying=True)
    now = watch_time(night)
    assert decide(night, low, FATEHPUR_LIKE, now).estimate.mean == pytest.approx(
        decide(night, VEG, FATEHPUR_LIKE, now).estimate.mean - 1.0)


def test_cut_potato_is_not_at_risk():
    potato = Field(id="p", name="x", lat=0, lon=0, crop="potato", sown="before_dussehra")
    assert threshold_for(potato, date(2027, 1, 25)) is None
    night = make_night(evening=date(2027, 1, 25), temps=[1.0] * 16)
    assert decide(night, potato, FATEHPUR_LIKE, watch_time(night)).state == "NOT_AT_RISK"


def test_green_potato_is_at_risk():
    potato = Field(id="p", name="x", lat=0, lon=0, crop="potato", sown="dussehra_diwali")
    assert threshold_for(potato, date(2026, 12, 20)) == 2.0


def test_mustard_stage_by_date():
    mustard = Field(id="m", name="x", lat=0, lon=0, crop="mustard", sown="before_dussehra")
    assert threshold_for(mustard, date(2026, 11, 15)) == -1.0
    assert threshold_for(mustard, date(2026, 12, 15)) == 1.0
    assert threshold_for(mustard, date(2027, 2, 20)) is None


def test_unknown_sowing_uses_most_sensitive_stage():
    mustard = Field(id="m", name="x", lat=0, lon=0, crop="mustard", sown="unknown")
    for day in (date(2026, 11, 15), date(2026, 12, 25), date(2027, 2, 10)):
        assert threshold_for(mustard, day) == 1.0


def test_vegetables_and_nursery_are_at_risk_all_winter():
    for crop in ("vegetable", "nursery"):
        field = Field(id="v", name="x", lat=0, lon=0, crop=crop)
        assert threshold_for(field, date(2026, 12, 1)) == 2.0
        assert threshold_for(field, date(2027, 2, 15)) == 2.0


def test_unknown_crop_is_refused():
    with pytest.raises(ValueError):
        threshold_for(Field(id="x", name="x", lat=0, lon=0, crop="cotton"), date(2026, 12, 1))


def test_bands():
    assert [band(p) for p in (0.19, 0.20, 0.49, 0.50)] == ["QUIET", "HEADS_UP", "HEADS_UP", "CALL"]


def test_trace_explains_itself():
    night = recorded("fatehpur", date(2026, 12, 13))
    decision = decide(night, VEG, memory_from_2024(), watch_time(night))
    rules = [line.rule for line in decision.trace]
    for wanted in ("forecast", "gap", "estimate", "threshold", "band"):
        assert wanted in rules
    by_rule = {line.rule: line for line in decision.trace}
    assert f"{decision.estimate.forecast_min:.1f}" in by_rule["forecast"].en
    assert f"{decision.estimate.forecast_min:.1f}" in by_rule["forecast"].hi
    assert "2" in by_rule["threshold"].en and "2" in by_rule["threshold"].hi
    assert "CALL" in by_rule["band"].en
    assert all(line.en and line.hi for line in decision.trace)


def test_stale_trace_says_why():
    decision = decide(None, VEG, FATEHPUR_LIKE, datetime(2026, 12, 13, 16, 30, tzinfo=IST))
    assert decision.trace and decision.trace[0].rule == "stale"


def test_a_forecast_of_fog_drops_the_clear_night_gap_and_says_why():
    clear = night_with_min(6.0, rh=50.0)
    foggy = night_with_min(6.0, rh=99.0)
    on_clear = decide(clear, VEG, FATEHPUR_LIKE, watch_time(clear))
    in_fog = decide(foggy, VEG, FATEHPUR_LIKE, watch_time(foggy))
    assert on_clear.estimate.gap_used == 8.0 and on_clear.state == "CALL"
    assert in_fog.estimate.gap_used == 2.0 and in_fog.state != "CALL"
    night_line = next(line for line in in_fog.trace if line.rule == "night")
    assert "fog" in night_line.en.lower() and "कोहरा" in night_line.hi
