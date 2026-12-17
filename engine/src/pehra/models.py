"""Plain data shapes shared across the engine. No behaviour lives here."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone

# India has one time zone and no daylight saving, so a fixed offset is exact.
IST = timezone(timedelta(hours=5, minutes=30), "IST")


@dataclass(frozen=True)
class Place:
    id: str
    name_en: str
    name_hi: str
    state: str
    lat: float
    lon: float


@dataclass(frozen=True)
class Hour:
    """One forecast hour. Any reading may be missing."""

    time: datetime  # timezone-aware, India time
    t2m: float | None = None
    dew_point: float | None = None
    cloud: float | None = None
    wind_kmh: float | None = None
    rh: float | None = None
    skin: float | None = None


@dataclass(frozen=True)
class NightForecast:
    place_id: str
    evening: date
    issued_at: datetime  # when this forecast was in Pehra's hands
    hours: tuple[Hour, ...]
    member_minima: tuple[float, ...] = ()  # empty for recorded nights
    source: str = ""


@dataclass(frozen=True)
class StationNight:
    """A thermometer reading: the lowest temperature on one morning."""

    place_id: str
    morning_of: date
    minimum_c: float
    source_url: str
    kind: str = "reported"  # "reported" (news or IMD release) or "daily" (archive)
    series: str = "unstated"  # which thermometer, where the source says


@dataclass(frozen=True)
class ReplayNight:
    id: str
    place_id: str
    evening: date
    crop: str
    sown: str
    label: str
    farmer: str
    farmer_en: str
    story_en: str = ""
    story_hi: str = ""
    story_url: str = ""


@dataclass(frozen=True)
class Field:
    """One farmer's field. `crop`: vegetable, mustard, potato or nursery.
    `sown`: before_dussehra, dussehra_diwali, after_diwali or unknown."""

    id: str
    name: str
    lat: float
    lon: float
    crop: str
    sown: str = "unknown"
    low_lying: bool = False
    place_id: str | None = None
