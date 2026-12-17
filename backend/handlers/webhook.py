"""What Telegram sends the bot: a /start link, a /demo request, or a tap on a button.

Telegram retries anything that is not answered 200, so every request that passes
the secret check is answered 200, whatever it held. A tap is recorded once; a second
tap, a late tap or a stranger's tap is answered politely and changes nothing.
"""

from __future__ import annotations

import base64
import hmac
import json
from datetime import timedelta

from pehra.words import bot

from handlers import answers, decide, send, store
from handlers.clock import stamp, wall_clock
from handlers.world import World, from_environment

ACTIONS = ("done", "cannot")
MORNING = ("frost", "clear")
PRACTICE_GAP = timedelta(minutes=10)
OK = {"statusCode": 200, "body": "ok"}


def _both(key: str, **names) -> str:
    return bot(key, "hi", **names) + "\n\n" + bot(key, "en", **names)


def _tell(world: World, chat, text: str) -> None:
    try:
        world.telegram.send_message(chat, text)
    except OSError:
        pass  # a blocked bot or a network fault must not make Telegram resend the update


def _answer(world: World, callback_id: str, text: str) -> None:
    try:
        world.telegram.answer_callback(callback_id, text)
    except OSError:
        pass


def _start(world: World, chat_id, words: list[str]) -> None:
    if len(words) < 2:
        _tell(world, chat_id, _both("hello"))
        return
    found = store.field_for_token(world, words[1])
    if found is None:
        _tell(world, chat_id, _both("unknown_link"))
        return
    field, role = found
    if not store.link_chat(world, chat_id, field["id"], role):
        _tell(world, chat_id, _both("taken"))
        return
    key = "welcome_farmer" if role == "farmer" else "welcome_neighbour"
    _tell(world, chat_id, bot(key, "hi", name=field["name"],
                              neighbour=field.get("neighbour_name", "")))


def _demo(world: World, chat_id, now) -> None:
    if not store.claim_practice(world, chat_id, stamp(now), stamp(now - PRACTICE_GAP)):
        _tell(world, chat_id, _both("demo_wait"))
        return
    if not store.take_practice_slot(world, stamp(now)[:10], world.daily_practice_cap):
        _tell(world, chat_id, _both("demo_full"))
        return
    _tell(world, chat_id, _both("demo_started"))
    decide.practice(world, chat_id, decide.PRACTICE_NIGHT, now)


def _message(world: World, message: dict, now) -> None:
    chat_id = message["chat"]["id"]
    words = (message.get("text") or "").split()
    command = words[0].split("@")[0] if words else ""
    if command == "/start":
        _start(world, chat_id, words)
    elif command == "/demo":
        _demo(world, chat_id, now)
    else:
        _tell(world, chat_id, _both("hello"))


def _night_for(world: World, ref: str, chat_id) -> tuple[str, str] | None:
    """The night a button answers, if the person tapping it may answer it."""
    kind, _, rest = ref.partition(":")
    if kind == "P" and rest:
        return f"PRACTICE#{chat_id}", f"NIGHT#{rest}"  # only ever the tapper's own run
    parts = rest.split(":")
    if kind == "F" and len(parts) == 2 and all(parts):
        field = store.get_field(world, parts[0])
        if field and field.get("chat_id") == chat_id:
            return f"FIELD#{parts[0]}", f"NIGHT#{parts[1]}"
    return None


def _tap(world: World, query: dict, now) -> None:
    callback_id = query["id"]
    chat_id = query.get("from", {}).get("id")
    action, _, ref = (query.get("data") or "").partition("|")
    if action not in ACTIONS + MORNING:
        _answer(world, callback_id, "")
        return
    night = _night_for(world, ref, chat_id)
    record = store.get_night(world, *night) if night else None
    if action in MORNING:
        if record is None or record.get("practice") or record.get("state") not in answers.GRADED:
            _answer(world, callback_id, bot("not_yours", "hi"))
        elif answers.morning(world, *night, frost=action == "frost", via="telegram", now=now):
            _answer(world, callback_id, bot("answer_saved", "hi"))
            _tell(world, chat_id, bot("morning_thanks", "hi"))
        else:
            _answer(world, callback_id, bot("already", "hi"))
        return
    if record is None or not record.get("follow"):
        _answer(world, callback_id, bot("not_yours", "hi"))
        return
    if not answers.confirm(world, *night, action, via="telegram", now=now):
        _answer(world, callback_id, bot("already", "hi"))
        return
    _answer(world, callback_id, bot("answer_saved", "hi"))
    words = record["follow"]["thanks" if action == "done" else "cannot"]
    _tell(world, chat_id, send._caption(record, words["hi"], words["en"]))


def _secret_ok(world: World, event: dict) -> bool:
    headers = {key.lower(): value for key, value in (event.get("headers") or {}).items()}
    given = headers.get("x-telegram-bot-api-secret-token", "")
    return bool(world.webhook_secret) and hmac.compare_digest(given.encode(),
                                                              world.webhook_secret.encode())


def run(world: World, event: dict, now=None) -> dict:
    if not _secret_ok(world, event):
        return {"statusCode": 403, "body": "forbidden"}
    now = now or wall_clock()
    body = event.get("body") or "{}"
    try:
        update = json.loads(base64.b64decode(body) if event.get("isBase64Encoded") else body)
    except ValueError:
        return OK
    if "callback_query" in update:
        _tap(world, update["callback_query"], now)
    elif "message" in update and "chat" in update["message"]:
        _message(world, update["message"], now)
    return OK


def handler(event: dict, context: object) -> dict:
    return run(from_environment(), event)
