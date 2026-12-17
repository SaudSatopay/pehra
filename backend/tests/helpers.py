"""Shared pieces for the backend tests: a recorded forecast dressed as a live one,
a Telegram that only remembers what it was asked to send, and field builders."""

from __future__ import annotations

import hashlib
import io
import json
from datetime import date, datetime
from urllib.parse import parse_qsl

import boto3
from botocore.exceptions import ClientError
from botocore.validate import validate_parameters
from pehra import live
from pehra import store as engine_store

from handlers import store

FROST_EVENING = date(2026, 12, 13)  # Fatehpur: forecast 7.9, thermometer 0.1
FROST_NOW = "2026-12-13T16:30:00+05:30"


def live_payload(place_id: str = "fatehpur", evening: date = FROST_EVENING) -> bytes:
    """The day-before forecast for a recorded night, named the way a live forecast is."""
    recorded = engine_store.load_recorded(place_id, evening)
    hourly = {"time": recorded["hourly"]["time"]}
    for name, series in recorded["hourly"].items():
        if name.endswith("_previous_day1"):
            hourly[name.removesuffix("_previous_day1")] = series
    return json.dumps({"utc_offset_seconds": recorded["utc_offset_seconds"],
                       "hourly": hourly}).encode()


class FakeTelegram:
    """Records every call. Fails the way Telegram does when told to."""

    def __init__(self) -> None:
        self.sent: list[dict] = []
        self.fail = False

    def _remember(self, method: str, **fields) -> dict:
        if self.fail:
            raise OSError("telegram is unreachable")
        self.sent.append({"method": method, **fields})
        return {"ok": True, "result": {"message_id": len(self.sent)}}

    def send_voice(self, chat_id, voice: bytes, caption: str, buttons=None) -> dict:
        return self._remember("sendVoice", chat_id=chat_id, voice=voice, caption=caption,
                              buttons=buttons or [])

    def send_message(self, chat_id, text: str, buttons=None) -> dict:
        return self._remember("sendMessage", chat_id=chat_id, text=text, buttons=buttons or [])

    def answer_callback(self, callback_id: str, text: str) -> dict:
        return self._remember("answerCallbackQuery", callback_id=callback_id, text=text)

    def texts(self, chat_id=None) -> list[str]:
        return [m.get("caption") or m.get("text", "") for m in self.sent
                if m["method"] != "answerCallbackQuery"
                and (chat_id is None or m["chat_id"] == chat_id)]


class FakePolly:
    """Checks each request against the real Polly API model that ships with boto3, then
    answers with bytes that stand for sound. (moto's Polly predates the Opus format.)"""

    CHECKED = ("OutputFormat", "Engine", "VoiceId", "LanguageCode", "TextType")

    def __init__(self) -> None:
        self.model = boto3.client("polly", region_name="ap-south-1").meta.service_model
        self.shape = self.model.operation_model("SynthesizeSpeech").input_shape

    def synthesize_speech(self, **request) -> dict:
        validate_parameters(request, self.shape)
        for name in self.CHECKED:
            allowed = self.shape.members[name].enum
            if name in request and request[name] not in allowed:
                raise ValueError(f"Polly has no {name} {request[name]!r}")
        if not request["Text"].startswith("<speak>"):
            raise ValueError("SSML must be wrapped in <speak>")
        sound = request["OutputFormat"].encode() + hashlib.sha256(request["Text"].encode()).digest()
        return {"AudioStream": io.BytesIO(sound), "ContentType": "audio/" + request["OutputFormat"]}


def seed_memories(world, until: date | None = date(2025, 12, 31)) -> None:
    """Each place's memory as the proof knew it (readings before 2026) unless told otherwise.
    With every reading in hand the Fatehpur gap is smaller and 13 December is a heads-up."""
    store.put_memories(world, live.memory_records(until=until))


def add_field(world, **over) -> dict:
    """A vegetable field at Fatehpur unless told otherwise."""
    place_id = over.pop("place_id", "fatehpur")
    place = engine_store.load_places()[place_id or "fatehpur"]
    details = {"name": "रामलाल", "name_en": "Ramlal", "lat": place.lat, "lon": place.lon,
               "crop": "vegetable", "place_id": place_id, "neighbour_name": "श्यामलाल"}
    details.update(over)
    field = store.new_field(**details)
    store.put_field(world, field)
    return field


def executions(world) -> list[dict]:
    listed = world.sfn.list_executions(stateMachineArn=world.machine_arn)["executions"]
    return [json.loads(world.sfn.describe_execution(executionArn=e["executionArn"])["input"])
            for e in listed]


class Runs:
    """Stands where Step Functions stands for the calls that resume a waiting run."""

    def __init__(self, sfn) -> None:
        self._sfn, self.resumed, self.gone = sfn, [], False

    def send_task_success(self, *, taskToken: str, output: str) -> dict:  # noqa: N803
        if self.gone:
            raise ClientError({"Error": {"Code": "TaskTimedOut", "Message": "too late"}},
                              "SendTaskSuccess")
        self.resumed.append((taskToken, json.loads(output)))
        return {}

    def __getattr__(self, name):
        return getattr(self._sfn, name)


def telegram_update(world, payload: dict, secret: str | None = None) -> dict:
    """An update as API Gateway hands it to the webhook."""
    return {"version": "2.0", "routeKey": "POST /telegram", "rawPath": "/telegram",
            "headers": {"content-type": "application/json",
                        "x-telegram-bot-api-secret-token":
                            world.webhook_secret if secret is None else secret},
            "requestContext": {"http": {"method": "POST", "path": "/telegram"}},
            "body": json.dumps(payload), "isBase64Encoded": False}


def text_from(chat_id: int, text: str) -> dict:
    return {"update_id": 1, "message": {"message_id": 1, "text": text,
                                        "chat": {"id": chat_id, "type": "private"},
                                        "from": {"id": chat_id, "first_name": "Visitor"}}}


def tap_from(chat_id: int, data: str) -> dict:
    return {"update_id": 2, "callback_query": {
        "id": f"tap-{chat_id}", "from": {"id": chat_id}, "data": data,
        "message": {"message_id": 7, "chat": {"id": chat_id, "type": "private"}}}}


def http(world, method: str, path: str, body=None, key: str | None = None,
         now: str | None = None, query: str = "") -> tuple[int, dict | None]:
    """A request as API Gateway's HTTP API hands it to the api function."""
    from handlers import api

    headers = {"content-type": "application/json"}
    if key is not None:
        headers["x-pehra-helper"] = key
    event = {"version": "2.0", "routeKey": "$default", "rawPath": path, "rawQueryString": query,
             "headers": headers,
             "requestContext": {"http": {"method": method, "path": path,
                                         "sourceIp": "203.0.113.9"}, "stage": "$default"},
             "body": None if body is None else (body if isinstance(body, str) else json.dumps(body)),
             "isBase64Encoded": False}
    if query:
        event["queryStringParameters"] = dict(parse_qsl(query))
    reply = api.run(world, event, now=datetime.fromisoformat(now) if now else None)
    return reply["statusCode"], json.loads(reply["body"]) if reply.get("body") else None
