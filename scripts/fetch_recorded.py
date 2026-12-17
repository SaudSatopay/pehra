"""Fetch the recorded weather data Pehra is calibrated and replayed on.

Run once:  uv run --project engine python scripts/fetch_recorded.py

Raw responses are saved exactly as received and committed. A file that already
exists is never fetched again, so the record cannot drift.

Sources
- Open-Meteo Previous Runs API: the forecast as it stood a day earlier.
- Open-Meteo Historical Weather API: hindsight weather for January 2023.
- NOAA Global Summary of the Day: daily station minimums (Churu, Hisar).
"""

from __future__ import annotations

import csv
import io
import sys
import time
import tomllib
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "engine" / "data"
RECORDED = DATA / "recorded"
DAILY = DATA / "daily"

HOURLY = [
    "temperature_2m",
    "dew_point_2m",
    "relative_humidity_2m",
    "cloud_cover",
    "wind_speed_10m",
]
PREVIOUS_RUNS = "https://previous-runs-api.open-meteo.com/v1/forecast"
ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"
GSOD = "https://www.ncei.noaa.gov/data/global-summary-of-the-day/access/{year}/{station}.csv"

DEC_2024 = ("2024-12-08", "2024-12-18")
JAN_2026 = ("2026-01-08", "2026-01-16")
DEC_2026 = ("2026-12-09", "2026-12-17")
# One mild winter, month by month, each file overlapping the next by a day.
WINTER_2024_25 = (
    ("2024-12-01", "2025-01-01"),
    ("2025-01-01", "2025-02-01"),
    ("2025-02-01", "2025-03-01"),
)

# (api, place, start, end)
FETCHES: list[tuple[str, str, str, str]] = (
    [("previous_runs", p, *DEC_2024)
     for p in ("fatehpur", "sikar", "narnaul", "bathinda", "pilani")]
    + [("previous_runs", p, *w) for p in ("churu", "hisar") for w in WINTER_2024_25]
    + [
        ("previous_runs", p, *JAN_2026)
        for p in (
            "fatehpur", "sikar", "churu", "pilani", "narnaul",
            "hisar", "gurugram", "bathinda", "jalandhar",
        )
    ]
    + [
        ("previous_runs", p, *DEC_2026)
        for p in ("fatehpur", "sikar", "churu", "pilani", "narnaul", "hisar", "bathinda")
    ]
    # Fatehpur's day-by-day readings reach a little past the three main windows.
    + [
        ("previous_runs", "fatehpur", "2024-12-17", "2024-12-21"),
        ("previous_runs", "fatehpur", "2026-01-04", "2026-01-09"),
        ("previous_runs", "fatehpur", "2026-12-07", "2026-12-10"),
    ]
    + [("archive", "jalandhar", "2023-01-12", "2023-01-20")]
)

# NOAA station identifiers
GSOD_STATIONS = {"churu": "42170099999", "hisar": "42131099999"}
GSOD_YEARS = (2024, 2025)
GSOD_KEEP = ("2024-12-01", "2025-02-28")


def get(url: str, attempts: int = 4) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "pehra-frost-watch/0.1"})
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read()
        except OSError as error:  # timeouts and connection errors
            if attempt == attempts:
                raise
            print(f"retry {attempt} after {type(error).__name__}", file=sys.stderr)
            time.sleep(3 * attempt)
    raise RuntimeError("unreachable")


def fetch_weather(places: dict) -> None:
    RECORDED.mkdir(parents=True, exist_ok=True)
    for api, place, start, end in FETCHES:
        target = RECORDED / f"{place}_{api}_{start}_{end}.json"
        if target.exists():
            print("kept   ", target.name)
            continue
        variables = list(HOURLY)
        if api == "previous_runs":
            variables += [f"{v}_previous_day1" for v in HOURLY]
            variables.append("surface_temperature")
            base = PREVIOUS_RUNS
        else:
            base = ARCHIVE
        query = urllib.parse.urlencode(
            {
                "latitude": places[place]["lat"],
                "longitude": places[place]["lon"],
                "hourly": ",".join(variables),
                "timezone": "Asia/Kolkata",
                "start_date": start,
                "end_date": end,
            }
        )
        body = get(f"{base}?{query}")
        if b'"hourly"' not in body:
            print("FAILED ", target.name, body[:200], file=sys.stderr)
            continue
        target.write_bytes(body)
        print("fetched", target.name, len(body), "bytes")
        time.sleep(0.4)


def fetch_daily() -> None:
    raw_dir = DAILY / "raw"
    raw_dir.mkdir(parents=True, exist_ok=True)
    for place, station in GSOD_STATIONS.items():
        rows: list[tuple[str, float, str]] = []
        for year in GSOD_YEARS:
            raw = raw_dir / f"{place}_gsod_{year}.csv"
            if not raw.exists():
                raw.write_bytes(get(GSOD.format(year=year, station=station)))
                print("fetched", raw.name)
                time.sleep(0.4)
            reader = csv.DictReader(io.StringIO(raw.read_text(encoding="utf-8")))
            for record in reader:
                day = record["DATE"]
                fahrenheit = float(record["MIN"])
                if fahrenheit > 9000 or not (GSOD_KEEP[0] <= day <= GSOD_KEEP[1]):
                    continue
                celsius = round((fahrenheit - 32) * 5 / 9, 1)
                rows.append((day, celsius, record.get("MIN_ATTRIBUTES", "").strip()))
        out = DAILY / f"{place}.csv"
        with out.open("w", newline="", encoding="utf-8") as handle:
            writer = csv.writer(handle)
            writer.writerow(["morning_of", "minimum_c", "flag"])
            writer.writerows(sorted(rows))
        print("wrote  ", out.name, len(rows), "nights")


def main() -> None:
    places = tomllib.loads((DATA / "places.toml").read_text(encoding="utf-8"))
    fetch_weather(places)
    fetch_daily()


if __name__ == "__main__":
    main()
