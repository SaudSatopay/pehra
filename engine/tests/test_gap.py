"""Task 3: how far each place falls below the forecast on clear, calm nights."""

from datetime import date, timedelta

import pytest
from test_night import make_night

from pehra import store
from pehra.gap import (
    PlaceMemory,
    fit_memory,
    forecast_error_sd,
    nearest_memory,
    prior_memory,
)
from pehra.models import Place, StationNight
from pehra.openmeteo import parse_previous_runs

PLACES = {
    "a": Place("a", "A", "अ", "X", 28.0, 75.0),
    "b": Place("b", "B", "ब", "X", 29.0, 76.0),
}


def pair(place, evening, forecast_min, station_min, **sky):
    temps = [forecast_min + 6 - 0.5 * i for i in range(12)] + [forecast_min] * 4
    night = make_night(evening=evening, temps=temps, **sky)
    night = type(night)(place, night.evening, night.issued_at, night.hours)
    return night, StationNight(place, evening + timedelta(days=1), station_min, "https://x")


def test_gap_is_forecast_minus_station():
    memories = fit_memory([pair("a", date(2025, 1, 1), 7.0, 1.0),
                           pair("a", date(2025, 1, 2), 8.0, 1.0)], PLACES)
    assert memories["a"].gap_clear_mean == pytest.approx(6.5)
    assert memories["a"].n == 2


def test_only_clear_calm_nights_are_used():
    clear = [pair("a", date(2025, 1, 1), 7.0, 1.0), pair("a", date(2025, 1, 2), 7.0, 1.0)]
    cloudy = pair("a", date(2025, 1, 3), 7.0, 6.5, cloud=90.0)
    assert fit_memory([*clear, cloudy], PLACES)["a"] == fit_memory(clear, PLACES)["a"]


def test_a_single_night_gives_a_wide_spread():
    memory = fit_memory([pair("a", date(2025, 1, 1), 7.0, 1.0)], PLACES)["a"]
    assert memory.n == 1
    assert memory.gap_clear_sd >= 2.0


def test_spread_never_collapses_to_zero():
    same = [pair("a", date(2025, 1, d), 7.0, 1.0) for d in (1, 2, 3, 4)]
    assert fit_memory(same, PLACES)["a"].gap_clear_sd >= 1.0


def test_prior_is_pooled_and_wide():
    memories = fit_memory([pair("a", date(2025, 1, 1), 9.0, 1.0),
                           pair("a", date(2025, 1, 2), 9.0, 1.0),
                           pair("b", date(2025, 1, 1), 3.0, 2.0),
                           pair("b", date(2025, 1, 2), 3.0, 2.0)], PLACES)
    prior = prior_memory(memories)
    assert prior.gap_clear_mean == pytest.approx((8.0 + 1.0) / 2)
    assert prior.gap_clear_sd >= 2.0
    assert prior.n == 0


def test_prior_with_no_history_at_all_is_still_wide():
    prior = prior_memory({})
    assert prior.n == 0 and prior.gap_clear_sd >= 2.0


def test_far_field_gets_the_prior():
    memories = {"a": PlaceMemory("a", 28.0, 75.0, 8.0, 1.0, 5)}
    assert nearest_memory(29.8, 75.0, memories).n == 0  # about 200 km north


def test_nearby_field_gets_the_place_memory():
    memories = {"a": PlaceMemory("a", 28.0, 75.0, 8.0, 1.0, 5)}
    assert nearest_memory(28.2, 75.1, memories).place_id == "a"  # about 24 km


def test_forecast_error_sd_is_the_typical_miss():
    pairs = []
    for day, miss in zip((1, 2, 3, 4), (1.0, -1.0, 1.0, -1.0), strict=True):
        forecast, _ = pair("a", date(2025, 1, day), 5.0 + miss, 0.0)
        analysis, _ = pair("a", date(2025, 1, day), 5.0, 0.0)
        pairs.append((forecast, analysis))
    assert forecast_error_sd(pairs) == pytest.approx(1.0)


def test_fatehpur_gap_from_december_2024():
    places = store.load_places()
    pairs = []
    for row in store.load_stations():
        if row.place_id == "fatehpur" and row.morning_of.year == 2024:
            evening = row.morning_of - timedelta(days=1)
            payload = store.load_recorded("fatehpur", evening)
            pairs.append((parse_previous_runs(payload, "fatehpur", evening), row))
    assert len(pairs) >= 2
    memory = fit_memory(pairs, places)["fatehpur"]
    assert 7.5 <= memory.gap_clear_mean <= 9.0
