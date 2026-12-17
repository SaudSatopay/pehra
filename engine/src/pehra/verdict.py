"""Grading a night after the fact. The truth is a thermometer or a farmer, never Pehra."""

from __future__ import annotations

from pehra.decide import CALL, HEADS_UP, QUIET


def frost_observed(minimum_c: float | None, threshold: float) -> bool | None:
    """Did the air at the station fall to the crop's danger temperature? None if unknown."""
    if minimum_c is None:
        return None
    return minimum_c <= threshold


def classify(state: str, frost: bool | None) -> str:
    """One bucket per night. A heads-up is never counted as a hit."""
    if state not in (CALL, HEADS_UP, QUIET):
        return "not_scored"
    if frost is None:
        return "unknown"
    if state == CALL:
        return "hit" if frost else "false_alarm"
    if state == HEADS_UP:
        return "heads_up_frost" if frost else "heads_up_clear"
    return "miss" if frost else "correct_quiet"
