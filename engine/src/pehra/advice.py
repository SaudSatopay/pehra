"""What Pehra may tell a farmer to do. A fixed table, never generated.

Only three actions exist, each backed by FAO's Frost Protection and by India
Meteorological Department advisories. Smoke and chemical sprays are advised by
some agencies but are left out on purpose: FAO finds smoke does not help, and
there is no evidence for spraying on the night itself.
"""

from __future__ import annotations

from datetime import date

from pehra.decide import CALL, HEADS_UP, Decision
from pehra.models import Field

WATER = "water_evening"  # light irrigation before dark; moist soil holds the day's warmth
COVER = "cover_nursery"  # cover nursery beds and young plants; uncover by day
NO_HOE = "no_hoeing"  # loosened soil loses heat faster
ALL_ADVICE = (WATER, COVER, NO_HOE)

BY_CROP = {
    "vegetable": (WATER, COVER, NO_HOE),
    "nursery": (WATER, COVER),
    "potato": (WATER, NO_HOE),
    "mustard": (WATER, NO_HOE),
}


def advice_for(field: Field, on_date: date, watered_yesterday: bool = False) -> list[str]:
    """Actions for this crop tonight. Watering helps most on the first night of a spell."""
    actions = list(BY_CROP[field.crop])
    if watered_yesterday:
        actions.remove(WATER)
    return actions


def advice_for_decision(decision: Decision, field: Field, on_date: date,
                        watered_yesterday: bool = False) -> list[str]:
    """No warning, no advice: a quiet or undecided night says nothing about what to do."""
    if decision.state not in (CALL, HEADS_UP):
        return []
    return advice_for(field, on_date, watered_yesterday)
