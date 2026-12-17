"""Hands tonight's forecast, each field and its place's memory to the engine, writes
down what the engine decided, and starts one confirmation run per warned field.

No decision is made in this file. A recorded night can be run through the same
code for a visitor: it reads its forecast from the bundle packed for practice,
takes that evening as its clock, and writes only under the visitor's own keys.
"""

from __future__ import annotations

import json
import logging
from collections import Counter
from dataclasses import asdict
from datetime import date, datetime, time, timedelta

from botocore.exceptions import ClientError
from pehra import live
from pehra.advice import advice_for_decision
from pehra.decide import CALL, HEADS_UP, STALE, Decision, decide
from pehra.gap import nearest_memory
from pehra.models import IST, Field, NightForecast, Place
from pehra.night import evening_for
from pehra.openmeteo import parse_forecast, parse_previous_runs
from pehra.words import evening_kind, message

from handlers import harvest, store
from handlers.clock import clock, stamp
from handlers.world import World, from_environment

log = logging.getLogger(__name__)

LIVE_WAIT = 3600  # an hour for a tap, then a reminder; an hour more, then the neighbour
PRACTICE_WAIT = 60
PRACTICE_NIGHT = "fatehpur-2026-12-13"


def _forecast(world: World, cell_name: str, evening: date) -> NightForecast | None:
    """Tonight's kept forecast for a cell, or None when there is none or it cannot be read:
    either way the engine decides STALE and gives no advice."""
    try:
        found = world.s3.get_object(Bucket=world.bucket,
                                    Key=harvest.snapshot_key(evening.isoformat(), cell_name))
    except ClientError as error:
        if error.response["Error"]["Code"] in ("NoSuchKey", "404"):
            return None
        raise
    try:
        fetched_at = datetime.fromisoformat(found["Metadata"]["fetched-at"])
        return parse_forecast(json.loads(found["Body"].read()), cell_name, evening, fetched_at)
    except (KeyError, TypeError, ValueError, IndexError):
        log.warning("the kept forecast for %s on %s could not be read", cell_name, evening)
        return None


def _words(kind: str, field: Field, decision: Decision, advice: list[str],
           neighbour: str = "") -> dict:
    hindi = message(kind, "hi", field=field, decision=decision, advice=advice,
                    neighbour=neighbour)
    english = message(kind, "en", field=field, decision=decision, advice=advice,
                      neighbour=neighbour)
    return {"kind": kind, "hi": hindi.text, "en": english.text, "ssml": hindi.ssml}


def _written(decision: Decision, field: Field, evening: date, now: datetime, *,
             neighbour: str = "", called_yesterday: bool = False,
             watered_yesterday: bool = False) -> dict:
    """The engine's decision and its words, as a record."""
    advice = advice_for_decision(decision, field, evening, watered_yesterday)
    kind = evening_kind(decision.state, called_yesterday)
    words = _words(kind, field, decision, advice) if kind else None
    follow = None
    if decision.state == CALL:
        follow = {"neighbour": _words("neighbour", field, decision, advice, neighbour),
                  "thanks": _words("thanks", field, decision, advice),
                  "cannot": _words("cannot", field, decision, advice)}
    return {
        "evening": evening.isoformat(), "decided_at": stamp(now), "state": decision.state,
        "probability": decision.probability, "threshold": decision.threshold,
        "learning": decision.learning, "stage": decision.stage,
        "estimate": asdict(decision.estimate) if decision.estimate else None,
        "trace": [asdict(line) for line in decision.trace], "advice": advice,
        "message": words, "follow": follow, "delivery": "pending" if words else "none",
        "morning": (_words("morning", field, decision, advice)
                    if decision.state in (CALL, HEADS_UP) else None),
        "name": field.name, "crop": field.crop,
    }


def _start(world: World, record: dict, name: str, wait_seconds: int, practice: bool) -> str:
    run_input = {"pk": record["pk"], "sk": record["sk"], "kind": record["message"]["kind"],
                 "wait_seconds": wait_seconds, "practice": practice}
    try:
        arn = world.sfn.start_execution(stateMachineArn=world.machine_arn, name=name,
                                        input=json.dumps(run_input))["executionArn"]
    except ClientError as error:
        if error.response["Error"]["Code"] != "ExecutionAlreadyExists":
            raise
        # Started by an earlier try that died before writing the name down: it ran.
        arn = world.machine_arn.replace(":stateMachine:", ":execution:") + ":" + name
    store.update_night(world, record["pk"], record["sk"], execution_arn=arn)
    return arn


def watch(world: World, event: dict) -> dict:
    """The live watch: every field, tonight."""
    now = clock(event)
    evening = date.fromisoformat(event["evening"]) if event.get("evening") else evening_for(now)
    wait_seconds = int(event.get("wait_seconds", LIVE_WAIT))
    memories, places = store.load_memories(world)
    states: Counter[str] = Counter()
    already, failed = 0, []
    for item in store.list_fields(world):
        # One field's fault must not leave the fields after it without a decision.
        try:
            counted = _watch_one(world, item, evening, now, memories, places, wait_seconds)
        except Exception:
            log.exception("field %s could not be decided", item.get("id"))
            failed.append(item.get("id"))
            continue
        if counted is None:
            already += 1
        else:
            states[counted] += 1
    return {"evening": evening.isoformat(), "states": dict(states), "already": already,
            "failed": failed}


def _watch_one(world: World, item: dict, evening: date, now: datetime, memories, places,
               wait_seconds: int) -> str | None:
    """Decides one field. Returns the state written, or None when an earlier try this
    evening already decided it."""
    field = store.field_of(item)
    pk, sk = f"FIELD#{field.id}", f"NIGHT#{evening.isoformat()}"
    memory = memories.get(field.place_id or "") or nearest_memory(field.lat, field.lon,
                                                                   memories)
    last_night = store.get_night(world, pk, f"NIGHT#{evening - timedelta(days=1)}") or {}
    decision = decide(_forecast(world, harvest.cell(item), evening), field, memory, now,
                      place=places.get(memory.place_id))
    record = {
        "pk": pk, "sk": sk, "gsi1pk": sk, "gsi1sk": pk, "field_id": field.id,
        "label": item.get("label", "LIVE"), "name_en": item.get("name_en", field.name),
        "practice": False,
        "place_id": memory.place_id if memory.n or memory.n_other else None,
        **_written(decision, field, evening, now,
                   neighbour=item.get("neighbour_name", ""),
                   called_yesterday=last_night.get("state") == CALL,
                   watered_yesterday=last_night.get("answer") == "done"),
    }
    counted: str | None = decision.state
    if not store.put_night(world, record, once=True):
        earlier = store.get_night(world, pk, sk)
        if earlier.get("state") == STALE and decision.state != STALE:
            # An earlier try had no forecast; this one has. Nothing was sent for STALE.
            store.put_night(world, record, once=False)
        else:
            counted, record = None, earlier
            if not record.get("message") or record.get("execution_arn"):
                return None  # decided earlier this evening; its run (if any) started
    if record["message"]:
        _start(world, record, f"{field.id}-{evening.isoformat()}", wait_seconds, False)
    return counted


def practice(world: World, chat_id: int, night_id: str, started: datetime) -> dict:
    """A recorded night, through the same engine and the same run, for one visitor."""
    bundle = json.loads(world.s3.get_object(Bucket=world.bucket,
                                            Key=f"recorded/{night_id}.json")["Body"].read())
    night, place = bundle["night"], Place(**bundle["place"])
    evening = date.fromisoformat(night["evening"])
    now = datetime.combine(evening, time(16, 30), IST)
    field = Field(id=f"practice-{chat_id}", name=night["farmer"], lat=place.lat, lon=place.lon,
                  crop=night["crop"], sown=night["sown"])
    decision = decide(parse_previous_runs(bundle["payload"], place.id, evening), field,
                      live.memory_from(bundle["memory"]), now, place=place)
    pk, sk = f"PRACTICE#{chat_id}", f"NIGHT#{night_id}"
    record = {
        "pk": pk, "sk": sk, "gsi1pk": "PRACTICE", "gsi1sk": f"{stamp(started)}#{chat_id}",
        "field_id": field.id, "label": night["label"], "name_en": night["farmer_en"],
        "practice": True, "chat_id": chat_id, "night_id": night_id,
        "started_at": stamp(started), "reading": bundle["reading"],
        "place": {"name_en": place.name_en, "name_hi": place.name_hi},
        **_written(decision, field, evening, now, neighbour=night.get("neighbour", "")),
    }
    store.put_night(world, record, once=False)
    if record["message"]:
        _start(world, record, f"practice-{chat_id}-{int(started.timestamp())}",
               PRACTICE_WAIT, True)
    return {"evening": evening.isoformat(), "states": {decision.state: 1}, "already": 0}


def run(world: World, event: dict) -> dict:
    if event.get("practice"):
        started = clock({"now": event.get("now")})
        return practice(world, int(event["chat_id"]), event.get("night_id", PRACTICE_NIGHT),
                        started)
    return watch(world, event)


def handler(event: dict, context: object) -> dict:
    return run(from_environment(), event or {})
