"""Seeding: the invented fields the live watch runs on from the first deploy, each
place's memory, and the recorded nights a visitor can practise with."""

import json

import seed
from handlers import store


def test_seed_fields_are_marked_simulated(world):
    seed.seed(world)
    fields = store.list_fields(world)
    assert len(fields) == 8
    assert {f["label"] for f in fields} == {"SIMULATED"}
    assert {f["crop"] for f in fields} == {"vegetable", "mustard", "potato", "nursery"}
    assert all(f["name"] != f["name_en"] for f in fields)  # a name in each script
    assert store.new_field(name="x", lat=28.0, lon=75.0, crop="mustard")["label"] == "LIVE"


def test_a_seed_field_has_a_link_anyone_can_open(world):
    seed.seed(world)
    field, role = store.field_for_token(world, "seed-fatehpur")
    assert (field["id"], role) == ("seed-fatehpur", "farmer")
    assert store.field_for_token(world, "seed-fatehpur-n")[1] == "neighbour"


def test_seeding_twice_changes_nothing_and_keeps_linked_chats(world):
    seed.seed(world)
    store.link_chat(world, 77, "seed-fatehpur", "farmer")
    seed.seed(world)
    assert len(store.list_fields(world)) == 8
    assert store.get_field(world, "seed-fatehpur")["chat_id"] == 77


def test_seed_brings_every_measured_place_and_the_practice_nights(world):
    report = seed.seed(world)
    memories, places = store.load_memories(world)
    assert {"churu", "fatehpur", "hisar"} <= set(memories)
    assert places["fatehpur"].name_hi == "फतेहपुर, सीकर"
    bundle = json.loads(world.s3.get_object(
        Bucket=world.bucket, Key="recorded/fatehpur-2026-12-13.json")["Body"].read())
    assert bundle["night"]["label"] == "RECORDED"
    assert report == {"fields": 8, "places": len(memories), "practice_nights": report["practice_nights"]}
    assert report["practice_nights"] >= 1
