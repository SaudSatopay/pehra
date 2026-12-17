"""A farmer's two answers, wherever they come from: the page or a Telegram button.

Each is recorded once. Whichever way arrives first wins; the other is told it is
already recorded. The evening answer also resumes the run waiting for it."""

from __future__ import annotations

from pehra.decide import CALL, HEADS_UP, QUIET
from pehra.verdict import classify

from handlers import runs, store
from handlers.clock import stamp

CONFIRMS = ("done", "cannot")
GRADED = (CALL, HEADS_UP, QUIET)  # the states a morning answer can grade


def confirm(world, pk: str, sk: str, answer: str, via: str, now, by: str = "farmer") -> bool:
    if answer not in CONFIRMS:
        raise ValueError("answer must be done or cannot")
    if not store.update_night(world, pk, sk, unless_set="answer", answer=answer,
                              confirmed_via=via, confirmed_by=by, answered_at=stamp(now)):
        return False
    token = (store.get_night(world, pk, sk) or {}).get("task_token")
    if token:
        runs.resume(world, token, answer)  # a late answer finds nothing waiting; that is fine
    return True


def morning(world, pk: str, sk: str, frost: bool, via: str, now) -> bool:
    """Was there frost on the field? The farmer's word grades the night."""
    record = store.get_night(world, pk, sk)
    if record is None or record.get("state") not in GRADED:
        return False
    return store.update_night(world, pk, sk, unless_set="morning_answer",
                              morning_answer="frost" if frost else "clear", frost_seen=frost,
                              outcome=classify(record["state"], frost), truth="farmer",
                              morning_via=via, morning_at=stamp(now))
