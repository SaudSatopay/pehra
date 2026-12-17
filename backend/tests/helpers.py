"""Shared pieces for the backend tests: a recorded forecast dressed as a live one,
a Telegram that only remembers what it was asked to send, and field builders."""

from __future__ import annotations

import json
from datetime import date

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
