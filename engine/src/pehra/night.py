"""The night Pehra watches, and what kind of night it is.

A frost night on these plains is a radiative one: a clear sky, little wind and
dry air let the ground lose heat to space. Cloud, wind and moist air each
weaken that. The score below says how strongly tonight has that character.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from pehra.models import IST, Hour, NightForecast

NIGHT_STARTS = time(18, 0)
NIGHT_ENDS = time(9, 0)
MIN_HOURS = 8  # fewer usable hours than this and Pehra will not judge the night
# The cold comes towards dawn. A forecast missing more than one of these hours cannot say
# how low the night goes, however many evening hours it has.
SMALL_HOURS = range(2, 8)  # 02:00 to 07:00, India time
SMALL_HOURS_MISSING_ALLOWED = 1

CLEAR_CLOUD = 20.0  # percent; mean cloud below this is a clear night
# FAO's calm limit is 2 m/s measured at crop height (2 m). Forecast wind is at
# 10 m, where the same air moves at about 2.7 m/s, which is 10 km/h.
CALM_WIND_KMH = 10.0
# Fog and frost do not share a night: once the air saturates, the fog blankets the ground
# and the fall stops near the dew point. When the forecast's own humidity peaks above 90%
# the clear-night gap is scaled back, and at 97% it is dropped. Both numbers are set by
# hand. The rule was written on 17 Dec 2026, after the first full test called frost on four
# foggy January nights at Fatehpur. See docs/proof.md, "What the first run got wrong".
FOG_STARTS_RH = 90.0
FOG_FULL_RH = 97.0


@dataclass(frozen=True)
class NightSummary:
    forecast_min: float
    min_time: datetime
    mean_cloud: float
    mean_wind: float
    rh_evening: float | None
    dew_evening: float | None
    score: float  # 0 (not a radiative night) to 1 (clear, calm and dry)
    usable_hours: int
    rh_peak: float | None = None  # the most humid hour the forecast expects tonight


def night_window(evening: date) -> tuple[datetime, datetime]:
    """18:00 on `evening` to 09:00 the next morning, India time, whatever the machine's zone."""
    start = datetime.combine(evening, NIGHT_STARTS, IST)
    end = datetime.combine(evening + timedelta(days=1), NIGHT_ENDS, IST)
    return start, end


def evening_for(now: datetime) -> date:
    """The evening whose night `now` belongs to. Before noon it is still last night."""
    if now.tzinfo is None:
        raise ValueError("a clock without a time zone cannot say which night it is in India")
    local = now.astimezone(IST)
    return local.date() if local.hour >= 12 else local.date() - timedelta(days=1)


def _known(value: float | None) -> bool:
    """A reading that is there and is a number (a feed's NaN is a missing reading)."""
    return value is not None and value == value


def hours_in_window(forecast: NightForecast) -> list[Hour]:
    start, end = night_window(forecast.evening)
    return [h for h in forecast.hours if start <= h.time <= end]


def _covers_small_hours(hours: list[Hour]) -> bool:
    have = {h.time.astimezone(IST).hour for h in hours if _known(h.t2m)}
    missing = sum(1 for hour in SMALL_HOURS if hour not in have)
    return missing <= SMALL_HOURS_MISSING_ALLOWED


def window_min(forecast: NightForecast) -> float | None:
    hours = hours_in_window(forecast)
    values = [h.t2m for h in hours if _known(h.t2m)]
    if len(values) < MIN_HOURS or not _covers_small_hours(hours):
        return None
    return min(values)


def _clamp(value: float) -> float:
    return max(0.0, min(1.0, value))


def fog_share(rh_peak: float | None) -> float:
    """0 when the forecast expects no fog, 1 when it expects saturated air. Unknown is 0."""
    if rh_peak is None:
        return 0.0
    return _clamp((rh_peak - FOG_STARTS_RH) / (FOG_FULL_RH - FOG_STARTS_RH))


def radiative_score(mean_cloud: float, mean_wind: float, rh_evening: float | None,
                    rh_peak: float | None = None) -> float:
    cloud = _clamp((70.0 - mean_cloud) / 60.0)  # full marks to 10% cloud, none at 70%
    wind = _clamp((20.0 - mean_wind) / (20.0 - CALM_WIND_KMH))  # full marks to the calm limit
    if rh_evening is None:
        dry = 0.9
    else:
        dry = 1.0 - 0.3 * _clamp((rh_evening - 60.0) / 35.0)  # moist air costs up to 30%
    return round(cloud * wind * dry * (1.0 - fog_share(rh_peak)), 3)


def summarise(forecast: NightForecast) -> NightSummary | None:
    """Read one night. Returns None when there is not enough to judge it honestly."""
    hours = hours_in_window(forecast)
    with_temperature = [h for h in hours if _known(h.t2m)]
    clouds = [h.cloud for h in hours if _known(h.cloud)]
    winds = [h.wind_kmh for h in hours if _known(h.wind_kmh)]
    if len(with_temperature) < MIN_HOURS or not clouds or not winds:
        return None
    if not _covers_small_hours(hours):
        return None
    coldest = min(with_temperature, key=lambda h: h.t2m)
    mean_cloud = sum(clouds) / len(clouds)
    mean_wind = sum(winds) / len(winds)
    rh_evening = next((h.rh for h in hours if _known(h.rh)), None)
    dew_evening = next((h.dew_point for h in hours if _known(h.dew_point)), None)
    rh_peak = max((h.rh for h in hours if _known(h.rh)), default=None)
    return NightSummary(
        forecast_min=coldest.t2m,
        min_time=coldest.time,
        mean_cloud=round(mean_cloud, 1),
        mean_wind=round(mean_wind, 1),
        rh_evening=rh_evening,
        dew_evening=dew_evening,
        score=radiative_score(mean_cloud, mean_wind, rh_evening, rh_peak),
        usable_hours=len(with_temperature),
        rh_peak=rh_peak,
    )


def is_clear_calm(summary: NightSummary) -> bool:
    """A frost-type night: clear, still, and not forecast to turn to fog."""
    return (summary.mean_cloud < CLEAR_CLOUD and summary.mean_wind < CALM_WIND_KMH
            and fog_share(summary.rh_peak) < 0.5)
