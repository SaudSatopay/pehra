"""8:30 AM: grade last night, and ask each warned farmer whether frost fell.

A night is graded by the farmer's answer, or failing that by a thermometer reading
passed in with the event ({"readings": {"fatehpur": 0.1}}). With neither it stays
"unknown". Pehra's own estimate never grades Pehra.
"""

from __future__ import annotations

from collections import Counter
from datetime import timedelta

from pehra.decide import CALL, HEADS_UP
from pehra.models import IST
from pehra.verdict import classify, frost_observed
from pehra.words import bot

from handlers import send, speak, store
from handlers.clock import clock, stamp
from handlers.world import World, from_environment


def _grade(world: World, record: dict, readings: dict) -> str:
    reading = readings.get(record.get("place_id") or "")
    frost = None
    if reading is not None and record.get("threshold") is not None:
        frost = frost_observed(float(reading), record["threshold"])
    outcome = classify(record["state"], frost)
    changes = {"outcome": outcome}
    if frost is not None:
        changes.update(truth="station", reading=float(reading))
    store.update_night(world, record["pk"], record["sk"], unless_set="morning_answer", **changes)
    return outcome


def _ask(world: World, record: dict, now) -> bool:
    if record.get("state") not in (CALL, HEADS_UP) or not record.get("morning"):
        return False
    if record.get("morning_answer") or record.get("asked_at"):
        return False
    field = store.get_field(world, record["field_id"]) or {}
    if not field.get("chat_id"):
        return False
    if not store.update_night(world, record["pk"], record["sk"], unless_set="asked_at",
                              asked_at=stamp(now)):
        return False  # another run asked first
    night = send.ref(record)
    buttons = [[{"text": bot("frost", "hi"), "callback_data": f"frost|{night}"}],
               [{"text": bot("clear", "hi"), "callback_data": f"clear|{night}"}]]
    words = record["morning"]
    try:
        key = speak.clip(world, words["ssml"], "ogg_opus")
        sound = world.s3.get_object(Bucket=world.bucket, Key=key)["Body"].read()
        world.telegram.send_voice(field["chat_id"], sound, words["hi"], buttons)
    except OSError:
        return False
    return True


def run(world: World, event: dict, now=None) -> dict:
    now = now or clock(event)
    evening = (now.astimezone(IST).date() - timedelta(days=1)).isoformat()
    readings = event.get("readings") or {}
    outcomes: Counter[str] = Counter()
    asked = 0
    for record in store.nights_of(world, evening):
        if record.get("practice"):
            continue
        if not record.get("morning_answer"):
            outcomes[_grade(world, record, readings)] += 1
        asked += _ask(world, record, now)
    return {"evening": evening, "outcomes": dict(outcomes), "asked": asked}


def handler(event: dict, context: object) -> dict:
    return run(from_environment(), event or {})
