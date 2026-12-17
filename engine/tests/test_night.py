"""Task 2: the night window and what kind of night it is."""

from datetime import UTC, date, datetime, timedelta

import pytest

from pehra.models import IST, Hour, NightForecast
from pehra.night import (
    evening_for,
    is_clear_calm,
    night_window,
    radiative_score,
    summarise,
)


def make_night(evening=date(2026, 12, 13), temps=None, cloud=0.0, wind=4.0, rh=40.0, hours=16):
    start = datetime(evening.year, evening.month, evening.day, 18, 0, tzinfo=IST)
    temps = temps or [10.0 - 0.3 * i for i in range(hours)]
    return NightForecast(
        place_id="test",
        evening=evening,
        issued_at=start - timedelta(hours=1, minutes=30),
        hours=tuple(
            Hour(time=start + timedelta(hours=i), t2m=t, dew_point=2.0, cloud=cloud,
                 wind_kmh=wind, rh=rh)
            for i, t in enumerate(temps)
        ),
    )


def test_window_is_india_time_under_utc():
    start, end = night_window(date(2026, 12, 13))
    assert start == datetime(2026, 12, 13, 12, 30, tzinfo=UTC)
    assert end == datetime(2026, 12, 14, 3, 30, tzinfo=UTC)
    assert start.utcoffset() == timedelta(hours=5, minutes=30)


def test_evening_for_uses_india_date_not_machine_date():
    # 19:30 UTC on the 13th is 01:00 on the 14th in India: still the night of the 13th.
    assert evening_for(datetime(2026, 12, 13, 19, 30, tzinfo=UTC)) == date(2026, 12, 13)
    # 11:00 UTC is 16:30 in India: the watch for the night of the 13th.
    assert evening_for(datetime(2026, 12, 13, 11, 0, tzinfo=UTC)) == date(2026, 12, 13)
    # 20:00 UTC on the 12th is 01:30 on the 13th in India: the night of the 12th.
    assert evening_for(datetime(2026, 12, 12, 20, 0, tzinfo=UTC)) == date(2026, 12, 12)


def test_evening_for_refuses_a_clock_without_a_zone():
    with pytest.raises(ValueError):
        evening_for(datetime(2026, 12, 13, 16, 30))


def test_clear_calm_night_scores_high():
    summary = summarise(make_night(cloud=0.0, wind=4.0, rh=40.0))
    assert summary.score > 0.8
    assert is_clear_calm(summary)


def test_cloudy_night_scores_low():
    summary = summarise(make_night(cloud=90.0, wind=4.0, rh=40.0))
    assert summary.score < 0.2
    assert not is_clear_calm(summary)


def test_windy_night_is_not_calm():
    summary = summarise(make_night(cloud=0.0, wind=18.0))
    assert not is_clear_calm(summary)
    assert summary.score < 0.3


def test_breeze_under_the_limit_still_counts_as_calm():
    # 10 km/h at 10 m is about 2 m/s at crop height, the limit FAO uses.
    assert is_clear_calm(summarise(make_night(cloud=5.0, wind=8.0)))


def test_summary_reports_the_forecast_minimum_and_its_hour():
    summary = summarise(make_night(temps=[9, 8, 7, 6, 5, 4, 3, 2.5, 2.0, 1.5, 1.0, 0.5, 0.8, 2, 4, 6]))
    assert summary.forecast_min == 0.5
    assert summary.min_time.hour == 5


def test_hours_outside_the_window_are_ignored():
    night = make_night(temps=[5.0] * 16)
    early = Hour(time=night.hours[0].time - timedelta(hours=2), t2m=-9.0, cloud=0, wind_kmh=1, rh=30)
    summary = summarise(NightForecast("test", night.evening, night.issued_at, (early, *night.hours)))
    assert summary.forecast_min == 5.0


def test_window_with_missing_hours():
    assert summarise(make_night(hours=7)) is None


def test_missing_sky_data_is_not_guessed():
    night = make_night()
    blind = tuple(Hour(time=h.time, t2m=h.t2m) for h in night.hours)
    assert summarise(NightForecast("test", night.evening, night.issued_at, blind)) is None


def test_forecast_fog_cancels_the_radiative_score():
    # Peak humidity over the night: below 90% it costs nothing, at 97% the forecast is saying fog.
    assert radiative_score(0.0, 4.0, 40.0, rh_peak=60.0) == 1.0
    assert radiative_score(0.0, 4.0, 40.0, rh_peak=89.0) == 1.0
    assert radiative_score(0.0, 4.0, 40.0, rh_peak=93.5) == 0.5
    assert radiative_score(0.0, 4.0, 40.0, rh_peak=97.0) == 0.0
    assert radiative_score(0.0, 4.0, 40.0, rh_peak=100.0) == 0.0


def test_missing_humidity_is_not_treated_as_fog():
    assert radiative_score(0.0, 4.0, 40.0, rh_peak=None) == 1.0


def test_summary_reports_the_peak_humidity_of_the_night():
    night = make_night(rh=55.0)
    wet_hour = night.hours[9]
    hours = (*night.hours[:9], Hour(wet_hour.time, wet_hour.t2m, wet_hour.dew_point,
                                    wet_hour.cloud, wet_hour.wind_kmh, 98.0), *night.hours[10:])
    summary = summarise(NightForecast(night.place_id, night.evening, night.issued_at, hours))
    assert summary.rh_peak == 98.0
    assert summary.score == 0.0


def test_a_fog_night_is_not_counted_as_clear_and_calm():
    assert is_clear_calm(summarise(make_night(rh=50.0)))
    assert not is_clear_calm(summarise(make_night(rh=98.0)))


def test_a_night_without_its_small_hours_is_not_judged():
    # Eight evening hours are enough in number, but the cold comes towards dawn. Judging
    # from 18:00-01:00 would read a frost night as a mild one.
    assert summarise(make_night(hours=8)) is None
    night = make_night()
    gaps = tuple(Hour(time=h.time, t2m=None if 3 <= h.time.hour <= 7 else h.t2m,
                      dew_point=h.dew_point, cloud=h.cloud, wind_kmh=h.wind_kmh, rh=h.rh)
                 for h in night.hours)
    assert summarise(NightForecast("test", night.evening, night.issued_at, gaps)) is None


def test_one_missing_small_hour_is_tolerated():
    night = make_night()
    one_gap = tuple(Hour(time=h.time, t2m=None if h.time.hour == 4 else h.t2m,
                         dew_point=h.dew_point, cloud=h.cloud, wind_kmh=h.wind_kmh, rh=h.rh)
                    for h in night.hours)
    assert summarise(NightForecast("test", night.evening, night.issued_at, one_gap)) is not None


def test_not_a_number_counts_as_missing():
    night = make_night()
    nan = float("nan")
    broken = tuple(Hour(time=h.time, t2m=nan if h.time.hour >= 3 and h.time.hour <= 7 else h.t2m,
                        dew_point=h.dew_point, cloud=nan, wind_kmh=h.wind_kmh, rh=h.rh)
                   for h in night.hours)
    assert summarise(NightForecast("test", night.evening, night.issued_at, broken)) is None
    cloud_nan = tuple(Hour(time=h.time, t2m=h.t2m, dew_point=h.dew_point,
                           cloud=nan if i else 90.0, wind_kmh=h.wind_kmh, rh=h.rh)
                      for i, h in enumerate(night.hours))
    summary = summarise(NightForecast("test", night.evening, night.issued_at, cloud_nan))
    assert summary is None or summary.mean_cloud == 90.0
