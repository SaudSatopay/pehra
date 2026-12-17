"""Reads the recorded data that ships with the engine."""

from __future__ import annotations

import csv
import json
import tomllib
from datetime import date, timedelta
from pathlib import Path

from pehra.models import Place, ReplayNight, StationNight

DATA_DIR = Path(__file__).resolve().parents[2] / "data"
NOAA_GSOD = "https://www.ncei.noaa.gov/products/land-based-station/global-summary-of-the-day"


def load_places() -> dict[str, Place]:
    raw = tomllib.loads((DATA_DIR / "places.toml").read_text(encoding="utf-8"))
    return {key: Place(id=key, **value) for key, value in raw.items()}


def load_stations(include_unconfirmed: bool = False) -> list[StationNight]:
    """Reported frost nights: readings taken from news and IMD releases.

    Each row was re-read at its source on 17 Dec 2026. Rows whose date could not
    be pinned down, or whose measurer is unofficial, are kept in the file for
    the record but are not used unless asked for.
    """
    with (DATA_DIR / "stations.csv").open(encoding="utf-8", newline="") as handle:
        return [
            StationNight(
                place_id=row["place_id"],
                morning_of=date.fromisoformat(row["morning_of"]),
                minimum_c=float(row["minimum_c"]),
                source_url=row["source_url"],
                kind="reported",
                series=row["series"],
            )
            for row in csv.DictReader(handle)
            if include_unconfirmed or row["status"] == "confirmed"
        ]


def load_daily(place_id: str) -> list[StationNight]:
    """Every night of one winter at a station, from NOAA's daily archive."""
    with (DATA_DIR / "daily" / f"{place_id}.csv").open(encoding="utf-8", newline="") as handle:
        return [
            StationNight(
                place_id=place_id,
                morning_of=date.fromisoformat(row["morning_of"]),
                minimum_c=float(row["minimum_c"]),
                source_url=NOAA_GSOD,
                kind="daily",
            )
            for row in csv.DictReader(handle)
        ]


def load_nights() -> list[ReplayNight]:
    raw = tomllib.loads((DATA_DIR / "nights.toml").read_text(encoding="utf-8"))
    return [
        ReplayNight(
            id=n["id"], place_id=n["place"], evening=n["evening"], crop=n["crop"],
            sown=n["sown"], label=n["label"], farmer=n["farmer"],
            story_en=n.get("story_en", ""), story_hi=n.get("story_hi", ""),
            story_url=n.get("story_url", ""),
        )
        for n in raw["night"]
    ]


def load_recorded(place_id: str, evening: date, api: str = "previous_runs") -> dict:
    """The raw response covering the night that starts on `evening`."""
    morning = evening + timedelta(days=1)
    for path in sorted((DATA_DIR / "recorded").glob(f"{place_id}_{api}_*.json")):
        start, end = path.stem.split("_")[-2:]
        if date.fromisoformat(start) <= evening and morning <= date.fromisoformat(end):
            return json.loads(path.read_text(encoding="utf-8"))
    raise FileNotFoundError(f"no recorded {api} data for {place_id} on the night of {evening}")
