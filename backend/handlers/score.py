"""What the helper and the public see about many fields at once."""

from __future__ import annotations

from collections import Counter

from handlers import store

UNGRADED = (None, "unknown", "not_scored")
SEASON_NIGHTS = 200


def low(record: dict | None) -> int | None:
    """The field's likely low as one or two digits."""
    estimate = (record or {}).get("estimate")
    return int(round(estimate["mean"])) if estimate else None


def group(record: dict | None) -> str:
    state = (record or {}).get("state")
    if state == "CALL":
        return "confirmed" if record.get("answer") == "done" else "no_reply"
    if state == "HEADS_UP":
        return "heads_up"
    if state in ("QUIET", "NOT_AT_RISK"):
        return "quiet"
    return "no_data"  # STALE, or not decided yet


GROUPS = ("confirmed", "no_reply", "heads_up", "quiet", "no_data")


def row(world, field: dict, record: dict | None) -> dict:
    record = record or {}
    site = world.site_url.rstrip("/")
    return {
        "id": field["id"], "name": field["name"], "name_en": field.get("name_en", field["name"]),
        "crop": field["crop"], "label": field.get("label", "LIVE"),
        "state": record.get("state"), "probability": record.get("probability"),
        "low": low(record), "learning": record.get("learning"),
        "linked": bool(field.get("chat_id")),
        "neighbour_linked": bool(field.get("neighbour_chat_id")),
        "delivery": record.get("delivery"), "answer": record.get("answer"),
        "reminded": bool(record.get("reminded_at")),
        "neighbour_told": bool(record.get("neighbour_told_at")),
        "needs_helper": bool(record.get("needs_helper")), "outcome": record.get("outcome"),
        "why": record.get("trace", []),
        "page": f"{site}/#/tonight/{field['token']}" if site else None,
    }


def register(world, fields: list[dict], evening: str) -> dict:
    nights = {n["field_id"]: n for n in store.nights_of(world, evening)}
    groups: dict[str, list[dict]] = {name: [] for name in GROUPS}
    for field in sorted(fields, key=lambda f: f.get("name_en", f["name"])):
        record = nights.get(field["id"])
        groups[group(record)].append(row(world, field, record))
    return {"evening": evening, "groups": groups, "scoreboard": scoreboard(world, fields)}


def scoreboard(world, fields: list[dict]) -> dict:
    """The season so far, one count per label. Practice runs are never in it."""
    boards: dict[str, Counter] = {}
    outcomes: dict[str, Counter] = {}
    for field in fields:
        label = field.get("label", "LIVE")
        board = boards.setdefault(label, Counter())
        graded = outcomes.setdefault(label, Counter())
        for record in store.nights_for_field(world, field["id"], SEASON_NIGHTS):
            board["nights"] += 1
            board["calls"] += record.get("state") == "CALL"
            board["heads_up"] += record.get("state") == "HEADS_UP"
            board["sent"] += record.get("delivery") == "telegram"
            board["opened"] += bool(record.get("opened_at"))
            board["confirmed"] += record.get("answer") == "done"
            board["neighbour_told"] += bool(record.get("neighbour_told_at"))
            if record.get("outcome") not in UNGRADED:
                graded[record["outcome"]] += 1
    return {label: {**{k: board[k] for k in ("nights", "calls", "heads_up", "sent", "opened",
                                             "confirmed", "neighbour_told")},
                    "outcomes": dict(outcomes[label])}
            for label, board in boards.items()}


def live_proof(world) -> dict:
    nights = [record for field in store.list_fields(world) if field.get("label") == "LIVE"
              for record in store.nights_for_field(world, field["id"], SEASON_NIGHTS)]
    graded = Counter(n["outcome"] for n in nights if n.get("outcome") not in UNGRADED)
    return {"since": min((n["evening"] for n in nights), default=None),
            "nights": sum(graded.values()), "counts": dict(graded)}


def practice(world, limit: int = 20) -> list[dict]:
    """Recent practice runs, newest first, with no chat ids."""
    runs = sorted(store.practice_runs(world), key=lambda r: r["started_at"], reverse=True)
    return [{"started_at": r["started_at"], "night": r["night_id"], "state": r["state"],
             "delivery": r.get("delivery"), "answer": r.get("answer"),
             "neighbour_told": bool(r.get("neighbour_told_at")), "closed": bool(r.get("closed_at"))}
            for r in runs[:limit]]
