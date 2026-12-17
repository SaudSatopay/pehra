"""Speaks for a waiting confirmation run: the warning, the reminder, the neighbour,
and the close. Every step survives a farmer who is not linked, a Telegram that is
down, and an answer that came by another way first. None of them decides anything.

Steps, as the state machine calls them:
  call       the voice note and its buttons; stores the run's task token
  remind     the same voice note again, with the new token
  neighbour  the neighbour's voice note, unless the farmer has answered "done"
  close      marks the night closed; a practice run is told what the thermometer read
"""

from __future__ import annotations

from datetime import date

from pehra.verdict import frost_observed
from pehra.words import bot, practice_label

from handlers import runs, store
from handlers.clock import clock, stamp
from handlers.world import World, from_environment


def ref(record: dict) -> str:
    """What a button carries to say which night it answers. Under 64 bytes."""
    if record.get("practice"):
        return f"P:{record['night_id']}"
    return f"F:{record['field_id']}:{record['evening']}"


def _caption(record: dict, hindi: str, english: str) -> str:
    """A farmer reads Hindi. A practice run is for visitors too, so it says both, labelled."""
    if not record.get("practice"):
        return hindi
    label = practice_label(date.fromisoformat(record["evening"]))
    return "\n\n".join((label, hindi, english))


def _chat(world: World, record: dict, role: str):
    if record.get("practice"):
        return record.get("chat_id")  # the visitor stands in for farmer and neighbour
    field = store.get_field(world, record["field_id"]) or {}
    return field.get("chat_id" if role == "farmer" else "neighbour_chat_id")


def _page_button(world: World, record: dict) -> dict | None:
    site = world.site_url.rstrip("/")
    if not site:
        return None
    if record.get("practice"):
        return {"text": bot("page_replay", "hi"), "url": f"{site}/#/night/{record['night_id']}"}
    field = store.get_field(world, record["field_id"]) or {}
    if not field.get("token"):
        return None
    return {"text": bot("page", "hi"), "url": f"{site}/#/tonight/{field['token']}"}


def _buttons(world: World, record: dict, confirm: bool) -> list[list[dict]]:
    rows = []
    if confirm:
        night = ref(record)
        rows.append([{"text": bot("done", "hi"), "callback_data": f"done|{night}"}])
        rows.append([{"text": bot("cannot", "hi"), "callback_data": f"cannot|{night}"}])
    page = _page_button(world, record)
    if page:
        rows.append([page])
    return rows


def _sound(world: World, record: dict, which: str) -> bytes | None:
    key = (record.get("audio") or {}).get(which)
    if not key:
        return None
    return world.s3.get_object(Bucket=world.bucket, Key=key)["Body"].read()


def _deliver(world: World, chat, sound: bytes | None, text: str, buttons) -> None:
    if sound:
        world.telegram.send_voice(chat, sound, text, buttons)
    else:
        world.telegram.send_message(chat, text, buttons)


def _warn(world: World, record: dict | None, event: dict, now) -> dict:
    if record is None or not record.get("message"):
        return {"delivery": "skipped"}
    pk, sk, token = record["pk"], record["sk"], event.get("token")
    if record.get("answer"):  # answered on the page before the bot asked
        if token:
            runs.resume(world, token, record["answer"])
        return {"delivery": "skipped"}
    if token:  # stored first, so a quick tap finds the wait it belongs to
        store.update_night(world, pk, sk, task_token=token)
    words = record["message"]
    if event["step"] == "call":
        text = _caption(record, words["hi"], words["en"])
    elif record.get("practice"):
        text = _caption(record, bot("practice_reminder", "hi"), bot("practice_reminder", "en"))
    else:
        text = bot("reminder", "hi") + "\n" + words["hi"]
    chat = _chat(world, record, "farmer")
    changes: dict = {}
    if chat is None:
        delivery = "page_only"
    else:
        try:
            _deliver(world, chat, _sound(world, record, "message"), text,
                     _buttons(world, record, confirm=token is not None))
            delivery = "telegram"
            changes["sent_at" if event["step"] == "call" else "reminded_at"] = stamp(now)
        except OSError:
            delivery = "failed"
    store.update_night(world, pk, sk, delivery=delivery, **changes)
    return {"delivery": delivery}


def _neighbour(world: World, record: dict | None, now) -> dict:
    if record is None or not record.get("follow") or record.get("answer") == "done":
        return {"told": False}
    words = record["follow"]["neighbour"]
    text = words["hi"]
    if record.get("practice"):
        text = _caption(record, bot("practice_neighbour", "hi") + "\n" + words["hi"],
                        bot("practice_neighbour", "en") + "\n" + words["en"])
    chat = _chat(world, record, "neighbour")
    try:
        if chat is None:
            raise OSError("the neighbour has not linked Telegram")
        _deliver(world, chat, _sound(world, record, "neighbour"), text, [])
    except OSError:
        store.update_night(world, record["pk"], record["sk"], needs_helper=True)
        return {"told": False}
    store.update_night(world, record["pk"], record["sk"], neighbour_told_at=stamp(now))
    return {"told": True}


def _ending(record: dict) -> str:
    reading, place = record.get("reading"), record.get("place") or {}
    frost = None
    if reading and record.get("threshold") is not None:
        frost = frost_observed(reading["minimum_c"], record["threshold"])
    key = {True: "practice_frost", False: "practice_clear", None: "practice_unknown"}[frost]
    shown = f"{reading['minimum_c']:g}" if reading else ""
    return _caption(record,
                    bot(key, "hi", place=place.get("name_hi", ""), reading=shown),
                    bot(key, "en", place=place.get("name_en", ""), reading=shown))


def _close(world: World, record: dict | None, now) -> dict:
    if record is None:
        return {"closed": False}
    if record.get("practice"):
        try:
            world.telegram.send_message(record["chat_id"], _ending(record))
        except OSError:
            pass
    store.update_night(world, record["pk"], record["sk"], closed_at=stamp(now))
    return {"closed": True}


def run(world: World, event: dict, now=None) -> dict:
    now = now or clock(event)
    record = store.get_night(world, event["pk"], event["sk"])
    step = event["step"]
    if step in ("call", "remind"):
        return _warn(world, record, event, now)
    if step == "neighbour":
        return _neighbour(world, record, now)
    if step == "close":
        return _close(world, record, now)
    raise ValueError(f"no step called {step!r}")


def handler(event: dict, context: object) -> dict:
    return run(from_environment(), event)
