"""The web app's API, behind API Gateway's HTTP API.

  GET  /tonight/{token}          the farmer's page: tonight, the week, the morning question
  POST /tonight/{token}/confirm  {"answer": "done" | "cannot"}
  POST /tonight/{token}/morning  {"frost": true | false}
  POST /fields                   enrol a field (helper key)
  GET  /register                 tonight's fields in groups, and the season (helper key)
  GET  /register/public          the same for invented fields and practice runs only
  GET  /proof                    the live watch's own count so far

A personal link is the only key a farmer has, so an unknown link is answered with
nothing but "not found". No response carries a chat id or a run's task token.
"""

from __future__ import annotations

import hmac
import json
from datetime import date, timedelta

from aws_lambda_powertools.event_handler import APIGatewayHttpResolver, Response
from pehra.models import IST
from pehra.night import evening_for

from handlers import answers, score, store
from handlers.clock import stamp, wall_clock
from handlers.world import World, from_environment

app = APIGatewayHttpResolver()
AUDIO_LINK_SECONDS = 12 * 3600


def _reply(status: int, body: dict) -> Response:
    return Response(status_code=status, content_type="application/json",
                    body=json.dumps(body, ensure_ascii=False))


def _world() -> World:
    return app.context["world"]


def _now():
    return app.context["now"]


def _body() -> dict:
    try:
        body = app.current_event.json_body
    except (ValueError, TypeError):
        return {}
    return body if isinstance(body, dict) else {}


def _helper() -> bool:
    given = app.current_event.headers.get("x-pehra-helper") or ""
    key = _world().helper_key
    return bool(key) and hmac.compare_digest(given.encode(), key.encode())


NOT_FOUND = {"error": "not found"}
NO_KEY = {"error": "the helper's key is needed"}


def _audio_link(record: dict) -> str | None:
    key = (record.get("audio") or {}).get("message_mp3")
    if not key:
        return None
    world = _world()
    return world.s3.generate_presigned_url("get_object",
                                           Params={"Bucket": world.bucket, "Key": key},
                                           ExpiresIn=AUDIO_LINK_SECONDS)


def _night(record: dict | None) -> dict | None:
    if record is None:
        return None
    words = record.get("message")
    return {
        "evening": record["evening"], "state": record["state"], "label": record.get("label"),
        "learning": record.get("learning"), "low": score.low(record),
        "threshold": record.get("threshold"), "advice": record.get("advice", []),
        "message": {k: words[k] for k in ("kind", "hi", "en")} if words else None,
        "audio": _audio_link(record), "answer": record.get("answer"),
        "outcome": record.get("outcome"), "why": record.get("trace", []),
        "decided_at": record.get("decided_at"),
    }


# India time, the hour the spec asks the morning question (5.5). Before it the night is
# still on: frost forms towards sunrise.
DAWN = 8


def _last_night(now) -> str | None:
    """The night whose morning it is, once it is light. Before dawn there is none: the
    warning stays up, and nobody is asked whether frost fell while it may still fall."""
    local = now.astimezone(IST)
    if local.hour < DAWN:
        return None
    return (local.date() - timedelta(days=1)).isoformat()


@app.get("/tonight/<token>")
def tonight(token: str):
    world, now = _world(), _now()
    found = store.field_for_token(world, token)
    if found is None:
        return _reply(404, NOT_FOUND)
    field, role = found
    pk = f"FIELD#{field['id']}"
    sk = f"NIGHT#{evening_for(now).isoformat()}"
    record = store.get_night(world, pk, sk)
    if record and role == "farmer":
        store.update_night(world, pk, sk, unless_set="opened_at", opened_at=stamp(now))
    last = _last_night(now)
    asked = store.get_night(world, pk, f"NIGHT#{last}") if last else None
    morning = None
    if asked and asked.get("state") in answers.GRADED:
        morning = {"evening": asked["evening"], "answered": bool(asked.get("morning_answer"))}
    return {
        "role": role,
        "field": {k: field.get(k) for k in ("name", "name_en", "crop", "label")},
        "night": _night(record),
        "week": [{k: n.get(k) for k in ("evening", "state", "answer", "outcome")}
                 for n in store.nights_for_field(world, field["id"], 7)],
        "morning": morning,
    }


@app.post("/tonight/<token>/confirm")
def confirm(token: str):
    world, now = _world(), _now()
    found = store.field_for_token(world, token)
    if found is None:
        return _reply(404, NOT_FOUND)
    field, role = found
    answer = _body().get("answer")
    if answer not in answers.CONFIRMS:
        return _reply(400, {"error": "answer must be done or cannot"})
    pk, sk = f"FIELD#{field['id']}", f"NIGHT#{evening_for(now).isoformat()}"
    record = store.get_night(world, pk, sk)
    if record is None or not record.get("follow"):
        return _reply(409, {"error": "nothing to confirm tonight"})
    won = answers.confirm(world, pk, sk, answer, via="page", now=now, by=role)
    return {"answer": store.get_night(world, pk, sk)["answer"], "already": not won}


@app.post("/tonight/<token>/morning")
def morning(token: str):
    world, now = _world(), _now()
    found = store.field_for_token(world, token)
    if found is None:
        return _reply(404, NOT_FOUND)
    frost = _body().get("frost")
    if not isinstance(frost, bool):
        return _reply(400, {"error": "frost must be true or false"})
    last = _last_night(now)
    if last is None:
        return _reply(409, {"error": "the night is not over yet"})
    pk, sk = f"FIELD#{found[0]['id']}", f"NIGHT#{last}"
    record = store.get_night(world, pk, sk)
    if record is None or record.get("state") not in answers.GRADED:
        return _reply(409, {"error": "no night to answer for"})
    won = answers.morning(world, pk, sk, frost, via="page", now=now)
    return {"outcome": store.get_night(world, pk, sk)["outcome"], "already": not won}


@app.post("/fields")
def enrol():
    if not _helper():
        return _reply(401, NO_KEY)
    world, body = _world(), _body()
    name = str(body.get("name") or "").strip()
    if not name or len(name) > 40:
        return _reply(400, {"error": "a name of up to 40 letters is needed"})
    try:
        lat, lon = float(body["lat"]), float(body["lon"])
    except (KeyError, TypeError, ValueError):
        return _reply(400, {"error": "lat and lon must be numbers"})
    try:
        field = store.new_field(name=name, name_en=str(body.get("name_en") or "").strip(),
                                lat=lat, lon=lon, crop=body.get("crop"),
                                sown=body.get("sown") or "unknown",
                                low_lying=body.get("low_lying") is True,
                                neighbour_name=str(body.get("neighbour_name") or "").strip())
    except ValueError as error:
        return _reply(400, {"error": str(error)})
    store.put_field(world, field)
    site, bot = world.site_url.rstrip("/"), world.bot_name
    link = (lambda token: f"https://t.me/{bot}?start={token}") if bot else (lambda token: None)
    return _reply(201, {"id": field["id"], "page": f"{site}/#/tonight/{field['token']}",
                        "telegram": link(field["token"]),
                        "neighbour_telegram": link(field["neighbour_token"])})


def _evening() -> str | Response:
    asked = app.current_event.get_query_string_value("evening")
    if not asked:
        return evening_for(_now()).isoformat()
    try:
        return date.fromisoformat(asked).isoformat()
    except ValueError:
        return _reply(400, {"error": "evening must be a date like 2026-12-13"})


@app.get("/register")
def helper_register():
    if not _helper():
        return _reply(401, NO_KEY)
    evening = _evening()
    if isinstance(evening, Response):
        return evening
    return score.register(_world(), store.list_fields(_world()), evening)


@app.get("/register/public")
def public_register():
    evening = _evening()
    if isinstance(evening, Response):
        return evening
    world = _world()
    invented = [f for f in store.list_fields(world) if f.get("label") == "SIMULATED"]
    return {**score.register(world, invented, evening), "practice": score.practice(world)}


@app.get("/proof")
def proof():
    return {"live": score.live_proof(_world())}


def run(world: World, event: dict, now=None) -> dict:
    app.append_context(world=world, now=now or wall_clock())
    return app.resolve(event, None)


def handler(event: dict, context: object) -> dict:
    return run(from_environment(), event)
