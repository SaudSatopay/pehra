"""Turns Open-Meteo responses into NightForecast records. Parsing only, no network."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone

from pehra.models import IST, Hour, NightForecast

# Response field -> Hour attribute
FIELDS = {
    "temperature_2m": "t2m",
    "dew_point_2m": "dew_point",
    "cloud_cover": "cloud",
    "wind_speed_10m": "wind_kmh",
    "relative_humidity_2m": "rh",
    "surface_temperature": "skin",
}
DAY_BEFORE = "_previous_day1"

# Hours kept around the night, so a replay can show the afternoon and the morning.
KEEP_FROM = time(15, 0)
KEEP_UNTIL = time(10, 0)


def _parse(payload: dict, place_id: str, evening: date, suffix: str, source: str,
           issued_at: datetime | None) -> NightForecast:
    hourly = payload["hourly"]
    offset = timezone(timedelta(seconds=payload.get("utc_offset_seconds", 19800)))
    start = datetime.combine(evening, KEEP_FROM, IST)
    end = datetime.combine(evening + timedelta(days=1), KEEP_UNTIL, IST)
    hours = []
    for index, stamp in enumerate(hourly["time"]):
        moment = datetime.fromisoformat(stamp).replace(tzinfo=offset).astimezone(IST)
        if not (start <= moment <= end):
            continue
        values = {}
        for field, attribute in FIELDS.items():
            series = hourly.get(field + suffix)
            values[attribute] = series[index] if series is not None else None
        hours.append(Hour(time=moment, **values))
    return NightForecast(
        place_id=place_id,
        evening=evening,
        issued_at=issued_at or datetime.combine(evening, time(16, 30), IST),
        hours=tuple(hours),
        source=source,
    )


def parse_previous_runs(payload: dict, place_id: str, evening: date,
                        issued_at: datetime | None = None) -> NightForecast:
    """The forecast as it stood a day before each hour: what Pehra could have known."""
    return _parse(payload, place_id, evening, DAY_BEFORE, "open-meteo day-before forecast",
                  issued_at)


def parse_forecast(payload: dict, place_id: str, evening: date,
                   issued_at: datetime) -> NightForecast:
    """A forecast fetched this evening. `issued_at` is when it reached Pehra's hands."""
    return _parse(payload, place_id, evening, "", "open-meteo forecast", issued_at)


def parse_analysis(payload: dict, place_id: str, evening: date,
                   issued_at: datetime | None = None) -> NightForecast:
    """The weather model's own account after the fact. Used for hindsight and error checks."""
    return _parse(payload, place_id, evening, "", "open-meteo analysis", issued_at)
