"""The one table, and the only module that knows its keys.

  FIELD#<id>      META            a field, its farmer and its two links
  FIELD#<id>      NIGHT#<date>    what Pehra decided that evening, and what followed
  PLACE#<id>      MEMORY          how far a measured place falls below its forecast
  TOKEN#<token>   FIELD           a personal link, to its field and role
  CHAT#<chat_id>  FIELD#<id>      a Telegram chat, to its field and role
  PRACTICE#<chat> NIGHT#<night>   a recorded night run for a visitor; never a real field

A second index lists things: every field, every place, one evening's records, practice runs.
"""

from __future__ import annotations

import secrets
from decimal import Decimal
from typing import Any

from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError
from pehra import live
from pehra.gap import PlaceMemory
from pehra.models import Field, Place

INDEX = "gsi1"
CROPS = ("vegetable", "mustard", "potato", "nursery")
SOWN = ("before_dussehra", "dussehra_diwali", "after_diwali", "unknown")


def stored(value: Any) -> Any:
    """DynamoDB keeps numbers as decimals and refuses floats."""
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {key: stored(inner) for key, inner in value.items()}
    if isinstance(value, list | tuple):
        return [stored(inner) for inner in value]
    return value


def plain(value: Any) -> Any:
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, dict):
        return {key: plain(inner) for key, inner in value.items()}
    if isinstance(value, list):
        return [plain(inner) for inner in value]
    return value


def _listed(world, partition: str) -> list[dict]:
    query = {"IndexName": INDEX, "KeyConditionExpression": Key("gsi1pk").eq(partition)}
    items: list[dict] = []
    while True:
        page = world.table.query(**query)
        items += page["Items"]
        if "LastEvaluatedKey" not in page:
            return [plain(item) for item in items]
        query["ExclusiveStartKey"] = page["LastEvaluatedKey"]


# Fields

def field_keys(field_id: str) -> dict:
    return {"pk": f"FIELD#{field_id}", "sk": "META",
            "gsi1pk": "FIELDS", "gsi1sk": f"FIELD#{field_id}"}


def new_field(*, name: str, lat: float, lon: float, crop: str, sown: str = "unknown",
              low_lying: bool = False, name_en: str = "", neighbour_name: str = "",
              place_id: str | None = None, label: str = "LIVE", id: str | None = None) -> dict:
    """A field as it is stored. Its links are random unless it is a seed field, whose
    links are its own id so that anyone can open them."""
    if crop not in CROPS:
        raise ValueError(f"Pehra does not watch {crop!r}")
    if sown not in SOWN:
        raise ValueError(f"{sown!r} is not a sowing answer")
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("that is not a place on the map")
    seeded = id is not None
    field_id = id or secrets.token_hex(4)
    return {
        "id": field_id, "name": name, "name_en": name_en or name, "lat": float(lat),
        "lon": float(lon), "crop": crop, "sown": sown, "low_lying": bool(low_lying),
        "neighbour_name": neighbour_name, "place_id": place_id, "label": label,
        "token": field_id if seeded else secrets.token_urlsafe(9),
        "neighbour_token": f"{field_id}-n" if seeded else secrets.token_urlsafe(9),
    }


def put_field(world, field: dict) -> None:
    world.table.put_item(Item=stored({**field_keys(field["id"]), **field}))
    for role in ("farmer", "neighbour"):
        token = field["token"] if role == "farmer" else field["neighbour_token"]
        world.table.put_item(Item={"pk": f"TOKEN#{token}", "sk": "FIELD",
                                   "field_id": field["id"], "role": role})


def get_field(world, field_id: str) -> dict | None:
    found = world.table.get_item(Key={"pk": f"FIELD#{field_id}", "sk": "META"}).get("Item")
    return plain(found) if found else None


def list_fields(world) -> list[dict]:
    return _listed(world, "FIELDS")


def field_of(item: dict) -> Field:
    return Field(id=item["id"], name=item["name"], lat=item["lat"], lon=item["lon"],
                 crop=item["crop"], sown=item.get("sown", "unknown"),
                 low_lying=item.get("low_lying", False), place_id=item.get("place_id"))


def field_for_token(world, token: str) -> tuple[dict, str] | None:
    """(field, role) for a personal link, or nothing."""
    link = world.table.get_item(Key={"pk": f"TOKEN#{token}", "sk": "FIELD"}).get("Item")
    field = get_field(world, link["field_id"]) if link else None
    return (field, link["role"]) if field else None


def link_chat(world, chat_id: int, field_id: str, role: str) -> bool:
    """Ties a chat to a field. The first chat to use a link keeps it: the link is also the
    page's address, which may be forwarded, and that must not move the warnings elsewhere.
    False when another chat already holds the field; the helper enrols the field again."""
    attribute = "chat_id" if role == "farmer" else "neighbour_chat_id"
    taken = _conditional(world, {
        "Key": {"pk": f"FIELD#{field_id}", "sk": "META"},
        "UpdateExpression": "SET #a = :chat",
        "ConditionExpression": "attribute_not_exists(#a) OR #a = :chat",
        "ExpressionAttributeNames": {"#a": attribute},
        "ExpressionAttributeValues": {":chat": chat_id},
    })
    if taken:
        world.table.put_item(Item={"pk": f"CHAT#{chat_id}", "sk": f"FIELD#{field_id}",
                                   "field_id": field_id, "role": role})
    return taken


# Places

def put_memories(world, records: list[dict]) -> None:
    for record in records:
        place = record["place_id"]
        world.table.put_item(Item=stored({"pk": f"PLACE#{place}", "sk": "MEMORY",
                                          "gsi1pk": "PLACES", "gsi1sk": f"PLACE#{place}",
                                          **record}))


def load_memories(world) -> tuple[dict[str, PlaceMemory], dict[str, Place]]:
    memories, places = {}, {}
    for record in _listed(world, "PLACES"):
        memory = live.memory_from(record)
        memories[memory.place_id] = memory
        places[memory.place_id] = Place(id=memory.place_id, name_en=record["name_en"],
                                        name_hi=record["name_hi"], state=record.get("state", ""),
                                        lat=memory.lat, lon=memory.lon)
    return memories, places


# Nights

def get_night(world, pk: str, sk: str) -> dict | None:
    found = world.table.get_item(Key={"pk": pk, "sk": sk}, ConsistentRead=True).get("Item")
    return plain(found) if found else None


def put_night(world, record: dict, *, once: bool) -> bool:
    """Writes a night's record. With `once`, an existing record is left alone and False returned."""
    extra = {"ConditionExpression": "attribute_not_exists(pk)"} if once else {}
    try:
        world.table.put_item(Item=stored(record), **extra)
    except ClientError as error:
        if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return False
        raise
    return True


def update_night(world, pk: str, sk: str, *, unless_set: str | None = None,
                 **changes: Any) -> bool:
    """Sets attributes on a night. With `unless_set`, only if that attribute is still empty."""
    names = {f"#k{i}": key for i, key in enumerate(changes)}
    values = {f":v{i}": stored(value) for i, value in enumerate(changes.values())}
    request = {
        "Key": {"pk": pk, "sk": sk},
        "UpdateExpression": "SET " + ", ".join(f"#k{i} = :v{i}" for i in range(len(changes))),
        "ExpressionAttributeNames": names, "ExpressionAttributeValues": values,
        "ConditionExpression": "attribute_exists(pk)",
    }
    if unless_set:
        request["ConditionExpression"] += " AND attribute_not_exists(#unless)"
        names["#unless"] = unless_set
    try:
        world.table.update_item(**request)
    except ClientError as error:
        if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return False
        raise
    return True


def nights_of(world, evening: str) -> list[dict]:
    return _listed(world, f"NIGHT#{evening}")


def _conditional(world, request: dict) -> bool:
    try:
        world.table.update_item(**request)
    except ClientError as error:
        if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return False
        raise
    return True


def claim_practice(world, chat_id: int, now: str, cutoff: str) -> bool:
    """One practice run per chat at a time: true if this chat's last one began at `cutoff`
    or earlier. Both are India-time stamps, which sort as text."""
    return _conditional(world, {
        "Key": {"pk": f"PRACTICE#{chat_id}", "sk": "LAST"},
        "UpdateExpression": "SET started = :now",
        "ConditionExpression": "attribute_not_exists(started) OR started <= :cutoff",
        "ExpressionAttributeValues": {":now": now, ":cutoff": cutoff}})


def take_practice_slot(world, day: str, cap: int) -> bool:
    """Counts a practice run against the day's cap, all visitors together."""
    return _conditional(world, {
        "Key": {"pk": "PRACTICE_DAY", "sk": day},
        "UpdateExpression": "ADD runs :one",
        "ConditionExpression": "attribute_not_exists(runs) OR runs < :cap",
        "ExpressionAttributeValues": {":one": 1, ":cap": cap}})


def practice_runs(world) -> list[dict]:
    return _listed(world, "PRACTICE")


def nights_for_field(world, field_id: str, limit: int = 7) -> list[dict]:
    """A field's most recent nights, newest first."""
    page = world.table.query(
        KeyConditionExpression=Key("pk").eq(f"FIELD#{field_id}") & Key("sk").begins_with("NIGHT#"),
        ScanIndexForward=False, Limit=limit)
    return [plain(item) for item in page["Items"]]
