"""What the live watch takes from the engine, as plain data that can travel.

The engine still imports nothing from AWS. A script outside it carries these
records to the table and the bucket; the handlers turn them back into engine types.
"""

from __future__ import annotations

from dataclasses import asdict, fields
from datetime import date, datetime, timedelta

from pehra import store
from pehra.calibrate import DAILY_PLACES, _pairs
from pehra.gap import PlaceMemory, fit_memory
from pehra.replay import memory_for


# A practice run's neighbour is invented too. The visitor's own chat stands in for both.
PRACTICE_NEIGHBOUR = "श्यामलाल"


def memory_records(until: date | None = None) -> list[dict]:
    """Every measured place's memory, with the place's names.

    The live watch learns from every reading in hand. `until` cuts the readings off at
    a morning, which is how the proof's memory (readings before 2026) is reproduced.
    """
    places = store.load_places()
    rows = store.load_stations() + [r for p in DAILY_PLACES for r in store.load_daily(p)]
    if until is not None:
        rows = [r for r in rows if r.morning_of <= until]
    memories = fit_memory(_pairs(rows), places)
    return [
        {**asdict(memory), "name_en": places[place_id].name_en,
         "name_hi": places[place_id].name_hi, "state": places[place_id].state}
        for place_id, memory in sorted(memories.items())
    ]


def memory_from(record: dict) -> PlaceMemory:
    """A stored record back into a memory. Extra keys, such as names, are ignored."""
    wanted = {f.name for f in fields(PlaceMemory)}
    return PlaceMemory(**{key: value for key, value in record.items() if key in wanted})


def _trim(payload: dict, evening: date) -> dict:
    """Only the hours around one night, so the bundle stays small."""
    start, end = evening.isoformat(), (evening + timedelta(days=2)).isoformat()
    hourly = payload["hourly"]
    keep = [i for i, stamp in enumerate(hourly["time"]) if start <= stamp[:10] < end]
    trimmed = {name: [series[i] for i in keep] for name, series in hourly.items()}
    return {"utc_offset_seconds": payload.get("utc_offset_seconds", 19800), "hourly": trimmed}


def practice_bundle(night_id: str) -> dict:
    """One recorded night, with only what Pehra could have known that evening."""
    night = next(n for n in store.load_nights() if n.id == night_id)
    if night.label != "RECORDED":
        raise ValueError(f"{night_id} has no day-before forecast, so it cannot be practised")
    place = store.load_places()[night.place_id]
    morning = night.evening + timedelta(days=1)
    reading = next((r for r in store.load_stations()
                    if r.place_id == place.id and r.morning_of == morning), None)
    return {
        "night": {"id": night.id, "evening": night.evening.isoformat(), "crop": night.crop,
                  "sown": night.sown, "label": night.label, "farmer": night.farmer,
                  "farmer_en": night.farmer_en, "neighbour": PRACTICE_NEIGHBOUR},
        "place": asdict(place),
        "memory": asdict(memory_for(place, night.evening)),
        "payload": _trim(store.load_recorded(night.place_id, night.evening), night.evening),
        "reading": None if reading is None else {
            "minimum_c": reading.minimum_c, "source_url": reading.source_url},
        "packed_at": datetime.now().astimezone().isoformat(timespec="seconds"),
    }
