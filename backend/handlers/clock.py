"""One clock for every handler. An event may carry its own `now`, so a recorded
night can be run as if it were that evening; otherwise the wall clock is used.
Either way the answer is in India time, whatever zone the machine is set to."""

from __future__ import annotations

from datetime import datetime

from pehra.models import IST


def wall_clock() -> datetime:
    return datetime.now(tz=IST)


def clock(event: dict | None) -> datetime:
    stamp = (event or {}).get("now")
    if not stamp:
        return wall_clock()
    now = datetime.fromisoformat(stamp)
    if now.tzinfo is None:
        raise ValueError("an event's clock must say which time zone it is in")
    return now.astimezone(IST)


def stamp(moment: datetime) -> str:
    return moment.astimezone(IST).isoformat(timespec="seconds")
