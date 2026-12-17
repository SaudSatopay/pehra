"""4:30 PM: fetch tonight's forecast for every field's patch of ground and keep
each reply exactly as it arrived. No judgement happens here."""

from __future__ import annotations

import json
from urllib.parse import urlencode

from pehra.night import evening_for
from pehra.openmeteo import FIELDS

from handlers import store
from handlers.clock import clock, stamp
from handlers.world import World, from_environment

FORECAST_API = "https://api.open-meteo.com/v1/forecast"


def cell(field: dict) -> str:
    """Fields within about a kilometre share one forecast, and one fetch."""
    return f"{field['lat']:.2f}_{field['lon']:.2f}"


def snapshot_key(evening: str, cell_name: str) -> str:
    return f"snapshots/{evening}/{cell_name}.json"


def forecast_url(lat: float, lon: float) -> str:
    return FORECAST_API + "?" + urlencode({
        "latitude": f"{lat:.2f}", "longitude": f"{lon:.2f}", "hourly": ",".join(FIELDS),
        "timezone": "Asia/Kolkata", "past_days": 1, "forecast_days": 2})


def run(world: World, event: dict) -> dict:
    now = clock(event)
    evening = evening_for(now).isoformat()
    cells = {cell(field): (field["lat"], field["lon"]) for field in store.list_fields(world)}
    fetched, failed = [], []
    for name, (lat, lon) in sorted(cells.items()):
        try:
            body = world.fetch(forecast_url(lat, lon))
            if "hourly" not in json.loads(body):
                raise ValueError("the reply holds no hourly forecast")
        except Exception:  # any failure means the same thing: no forecast for this cell tonight
            failed.append(name)
            continue
        world.s3.put_object(Bucket=world.bucket, Key=snapshot_key(evening, name), Body=body,
                            ContentType="application/json", Metadata={"fetched-at": stamp(now)})
        fetched.append(name)
    return {"now": stamp(now), "evening": evening, "fetched": fetched, "failed": failed}


def handler(event: dict, context: object) -> dict:
    world = from_environment()
    result = run(world, event or {})
    world.decide_later(result)
    return result
