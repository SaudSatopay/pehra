"""Puts in the table and the bucket what the live watch needs before its first
evening: each measured place's memory, the recorded nights a visitor can practise
with, and eight invented fields at the replay places.

Every seed field is SIMULATED. Its farmer does not exist; its links are public."""

from __future__ import annotations

import json

from pehra import live
from pehra import store as engine_store

from handlers import store
from handlers.world import World

# id, place, farmer (Hindi, English), neighbour, crop, sown
SEED_FIELDS = [
    ("seed-fatehpur", "fatehpur", "रामलाल", "Ramlal", "श्यामलाल", "vegetable", "unknown"),
    ("seed-sikar", "sikar", "भंवरलाल", "Bhanwarlal", "मदनलाल", "nursery", "unknown"),
    ("seed-churu", "churu", "सुमेर सिंह", "Sumer Singh", "ओमप्रकाश", "mustard", "dussehra_diwali"),
    ("seed-pilani", "pilani", "कमला देवी", "Kamla Devi", "संतोष देवी", "vegetable", "unknown"),
    ("seed-narnaul", "narnaul", "राजबीर", "Rajbir", "सतपाल", "mustard", "before_dussehra"),
    ("seed-hisar", "hisar", "सुरेंद्र", "Surender", "बलवान", "mustard", "after_diwali"),
    ("seed-bathinda", "bathinda", "गुरमीत", "Gurmeet", "जसविंदर", "potato", "dussehra_diwali"),
    ("seed-jalandhar", "jalandhar", "हरप्रीत", "Harpreet", "मनजीत", "potato", "after_diwali"),
]
KEPT_ON_RESEED = ("chat_id", "neighbour_chat_id")


def seed(world: World) -> dict:
    places = engine_store.load_places()
    for field_id, place_id, name, name_en, neighbour, crop, sown in SEED_FIELDS:
        place = places[place_id]
        field = store.new_field(id=field_id, name=name, name_en=name_en, lat=place.lat,
                                lon=place.lon, crop=crop, sown=sown, neighbour_name=neighbour,
                                place_id=place_id, label="SIMULATED")
        held = store.get_field(world, field_id) or {}
        field.update({key: held[key] for key in KEPT_ON_RESEED if key in held})
        store.put_field(world, field)

    records = live.memory_records()
    store.put_memories(world, records)

    practised = 0
    for night in engine_store.load_nights():
        if night.label != "RECORDED":
            continue
        body = json.dumps(live.practice_bundle(night.id), ensure_ascii=False).encode()
        world.s3.put_object(Bucket=world.bucket, Key=f"recorded/{night.id}.json", Body=body,
                            ContentType="application/json")
        practised += 1
    return {"fields": len(SEED_FIELDS), "places": len(records), "practice_nights": practised}
