"""4:30 PM: fetch tonight's forecast for every field's patch of ground and keep
each reply exactly as it arrived. No judgement happens here."""

from __future__ import annotations

import json
from collections.abc import Callable
from urllib.parse import urlencode

from botocore.exceptions import ClientError
from pehra.night import evening_for
from pehra.openmeteo import FIELDS

from handlers import store
from handlers.clock import clock, stamp
from handlers.world import World, from_environment

FORECAST_API = "https://api.open-meteo.com/v1/forecast"
TRIES = 3  # a blip at 4:30 must not leave a field without a forecast
# Stop fetching while this much of the function's time is left, so decide is always called
# and a cell that never answered is decided as STALE instead of nothing being written.
RESERVE_MS = 30_000


def cell(field: dict) -> str:
    """Fields within about a kilometre share one forecast, and one fetch."""
    return f"{field['lat']:.2f}_{field['lon']:.2f}"


def snapshot_key(evening: str, cell_name: str) -> str:
    return f"snapshots/{evening}/{cell_name}.json"


def forecast_url(lat: float, lon: float) -> str:
    return FORECAST_API + "?" + urlencode({
        "latitude": f"{lat:.2f}", "longitude": f"{lon:.2f}", "hourly": ",".join(FIELDS),
        "timezone": "Asia/Kolkata", "past_days": 1, "forecast_days": 2})


def _have(world: World, key: str) -> bool:
    try:
        world.s3.head_object(Bucket=world.bucket, Key=key)
    except ClientError:
        return False
    return True


def _fetch(world: World, url: str, remaining_ms: Callable[[], int]) -> bytes | None:
    for _ in range(TRIES):
        if remaining_ms() < RESERVE_MS:
            return None
        try:
            body = world.fetch(url)
            if "hourly" not in json.loads(body):
                raise ValueError("the reply holds no hourly forecast")
            return body
        except Exception:  # any failure means the same thing: try again, then give up
            continue
    return None


def run(world: World, event: dict,
        remaining_ms: Callable[[], int] = lambda: 10**9) -> dict:
    """A later run the same evening fetches only the cells still missing: a reply already
    kept is the one its decision was made from, and stays as it arrived."""
    now = clock(event)
    evening = evening_for(now).isoformat()
    cells = {cell(field): (field["lat"], field["lon"]) for field in store.list_fields(world)}
    fetched, failed, kept = [], [], []
    for name, (lat, lon) in sorted(cells.items()):
        key = snapshot_key(evening, name)
        if _have(world, key):
            kept.append(name)
            continue
        body = _fetch(world, forecast_url(lat, lon), remaining_ms)
        if body is None:
            failed.append(name)
            continue
        world.s3.put_object(Bucket=world.bucket, Key=key, Body=body,
                            ContentType="application/json", Metadata={"fetched-at": stamp(now)})
        fetched.append(name)
    return {"now": stamp(now), "evening": evening, "fetched": fetched, "failed": failed,
            "kept": kept}


def handler(event: dict, context: object) -> dict:
    world = from_environment()
    result = {"now": stamp(clock(event or {})), "evening": None}
    try:
        result = run(world, event or {},
                     getattr(context, "get_remaining_time_in_millis", lambda: 10**9))
    finally:
        world.decide_later(result)  # whatever happened, every field gets a record tonight
    return result
