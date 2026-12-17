"""When is this crop in danger? Screen-height air temperature at or below which damage is likely.

The leaf itself runs about 3°C colder than the air at screen height on a frost
night. That offset lives here, inside the thresholds, and nowhere else.
All values are hand-set starting points (FAO, Frost Protection, table 4.5).
"""

from __future__ import annotations

from datetime import date

from pehra.models import Field

# Farmers answer "when did you sow?" by festival, not by calendar.
SOWN_ON = {
    "before_dussehra": (10, 10),
    "dussehra_diwali": (10, 30),
    "after_diwali": (11, 18),
}

TENDER = 2.0  # vegetables, nurseries, potato in green leaf
MUSTARD_FLOWERING = 1.0
MUSTARD_VEGETATIVE = -1.0
MUSTARD_FLOWERS_FROM_DAY = 45
MUSTARD_HARVEST_FROM_DAY = 120
POTATO_FOLIAGE_UNTIL_DAY = 100


def days_since_sowing(sown: str, on_date: date) -> int | None:
    """Days from the sowing anchor to `on_date`, or None when the farmer did not know."""
    if sown not in SOWN_ON:
        return None
    month, day = SOWN_ON[sown]
    season_year = on_date.year if on_date.month >= 7 else on_date.year - 1
    return (on_date - date(season_year, month, day)).days


def stage_for(field: Field, on_date: date) -> str:
    age = days_since_sowing(field.sown, on_date)
    if field.crop in ("vegetable", "nursery"):
        return "tender_all_winter"
    if field.crop == "potato":
        if age is None:
            return "assumed_green"
        return "green_foliage" if age <= POTATO_FOLIAGE_UNTIL_DAY else "foliage_cut"
    if field.crop == "mustard":
        if age is None:
            return "assumed_flowering"
        if age < MUSTARD_FLOWERS_FROM_DAY:
            return "vegetative"
        return "flowering" if age <= MUSTARD_HARVEST_FROM_DAY else "near_harvest"
    raise ValueError(f"Pehra does not know the crop {field.crop!r}")


def threshold_for(field: Field, on_date: date) -> float | None:
    """The danger temperature for this field tonight, or None when nothing is left to protect."""
    return {
        "tender_all_winter": TENDER,
        "assumed_green": TENDER,
        "green_foliage": TENDER,
        "foliage_cut": None,
        "assumed_flowering": MUSTARD_FLOWERING,
        "vegetative": MUSTARD_VEGETATIVE,
        "flowering": MUSTARD_FLOWERING,
        "near_harvest": None,
    }[stage_for(field, on_date)]
