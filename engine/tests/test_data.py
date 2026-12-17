"""Task 1: recorded forecasts and dated station readings."""

from datetime import date, datetime, time, timedelta

from pehra import store
from pehra.models import IST
from pehra.openmeteo import parse_analysis, parse_previous_runs


def _night_min(forecast):
    values = [h.t2m for h in forecast.hours if h.t2m is not None and _in_night(h, forecast)]
    return min(values)


def _in_night(hour, forecast):
    start = datetime.combine(forecast.evening, time(18, 0), IST)
    end = datetime.combine(forecast.evening + timedelta(days=1), time(9, 0), IST)
    return start <= hour.time <= end


def test_every_station_row_has_a_source():
    rows = store.load_stations()
    assert len(rows) >= 10
    for row in rows:
        assert row.source_url.startswith("https://"), row


def test_unconfirmed_rows_are_kept_but_not_used():
    used = store.load_stations()
    everything = store.load_stations(include_unconfirmed=True)
    assert len(everything) > len(used)
    dropped = {(r.place_id, r.morning_of.isoformat()) for r in everything} - {
        (r.place_id, r.morning_of.isoformat()) for r in used}
    assert ("fatehpur", "2026-01-11") in dropped  # an unofficial reading


def test_station_rows_name_known_places():
    places = store.load_places()
    for row in store.load_stations():
        assert row.place_id in places, row.place_id


def test_fatehpur_day_before_forecast_2026_12_13():
    payload = store.load_recorded("fatehpur", date(2026, 12, 13))
    forecast = parse_previous_runs(payload, "fatehpur", date(2026, 12, 13))
    assert abs(_night_min(forecast) - 7.9) <= 0.3


def test_parsed_hours_are_india_time_and_cover_the_night():
    payload = store.load_recorded("fatehpur", date(2026, 12, 13))
    forecast = parse_previous_runs(payload, "fatehpur", date(2026, 12, 13))
    assert all(h.time.tzinfo is not None and h.time.utcoffset() == IST.utcoffset(None)
               for h in forecast.hours)
    stamps = {(h.time.day, h.time.hour) for h in forecast.hours}
    assert (13, 18) in stamps and (14, 9) in stamps


def test_analysis_and_forecast_are_different_series():
    payload = store.load_recorded("fatehpur", date(2024, 12, 13))
    forecast = parse_previous_runs(payload, "fatehpur", date(2024, 12, 13))
    analysis = parse_analysis(payload, "fatehpur", date(2024, 12, 13))
    assert forecast.source != analysis.source
    assert _night_min(forecast) != _night_min(analysis)


def test_missing_values_survive_parsing():
    payload = {
        "utc_offset_seconds": 19800,
        "hourly": {
            "time": ["2026-12-13T18:00", "2026-12-13T19:00", "2026-12-13T20:00"],
            "temperature_2m_previous_day1": [9.0, None, 8.0],
            "cloud_cover_previous_day1": [None, None, 0],
        },
    }
    forecast = parse_previous_runs(payload, "fatehpur", date(2026, 12, 13))
    assert len(forecast.hours) == 3
    assert forecast.hours[1].t2m is None
    assert forecast.hours[0].cloud is None
    assert forecast.hours[2].wind_kmh is None


def test_daily_station_files_load():
    rows = store.load_daily("churu")
    assert len(rows) >= 40
    assert all(r.kind == "daily" and r.place_id == "churu" for r in rows)
    assert all(-10 < r.minimum_c < 30 for r in rows)
