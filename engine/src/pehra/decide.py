"""The decision: should this farmer be called tonight?

Plain arithmetic, no model. Every decision carries a trace that says, in Hindi
and English, which numbers went in and which rule fired.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime, timedelta
from statistics import pstdev

from pehra.gap import ASSUMED, MIN_CLEAR_NIGHTS, PRIOR_MIN_SD, PlaceMemory
from pehra.models import Field, NightForecast, Place
from pehra.night import NightSummary, fog_share, summarise
from pehra.thresholds import stage_for, threshold_for

CALL, HEADS_UP, QUIET, STALE, NOT_AT_RISK = "CALL", "HEADS_UP", "QUIET", "STALE", "NOT_AT_RISK"

CALL_AT = 0.50
HEADS_UP_AT = 0.20
MAX_FORECAST_AGE = timedelta(hours=12)
MIN_SD = 1.0
LOW_LYING_EXTRA = 1.0  # cold air pools in hollows
LEARNING_MARGIN = 2.0  # an unmeasured place may only be called when the raw forecast is this close

CROP_NAMES = {
    "vegetable": ("Vegetables", "सब्ज़ी"),
    "mustard": ("Mustard", "सरसों"),
    "potato": ("Potato", "आलू"),
    "nursery": ("Nursery plants", "नर्सरी"),
}
STATE_HI = {CALL: "फ़ोन", HEADS_UP: "सावधान", QUIET: "चैन"}


@dataclass(frozen=True)
class Estimate:
    forecast_min: float  # what the weather model says, at screen height
    gap_used: float  # how far this place falls below it on a night like this
    mean: float  # forecast_min - gap_used: the field's likely low, at screen height
    sd: float
    score: float


@dataclass(frozen=True)
class TraceLine:
    rule: str
    en: str
    hi: str


@dataclass(frozen=True)
class Decision:
    state: str
    probability: float | None
    estimate: Estimate | None
    threshold: float | None
    learning: bool
    trace: tuple[TraceLine, ...]
    summary: NightSummary | None = None
    stage: str | None = None


def band(probability: float) -> str:
    if probability >= CALL_AT:
        return CALL
    return HEADS_UP if probability >= HEADS_UP_AT else QUIET


def _normal_cdf(z: float) -> float:
    return 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))


def _stale(reason_en: str, reason_hi: str, threshold: float | None) -> Decision:
    line = TraceLine("stale", f"No decision: {reason_en}. Pehra does not guess.",
                     f"फ़ैसला नहीं: {reason_hi}। पहरा अंदाज़ा नहीं लगाता।")
    return Decision(STALE, None, None, threshold, False, (line,))


def decide(forecast: NightForecast | None, field: Field, memory: PlaceMemory, now: datetime,
           error_sd: float = 1.0, place: Place | None = None,
           hindsight: bool = False) -> Decision:
    """`hindsight`: the forecast is the later analysis of the night, used where no forecast
    was archived. The decision is the same; its explanation says what it was made from."""
    crop_en, crop_hi = CROP_NAMES.get(field.crop, (field.crop, field.crop))
    on_date = forecast.evening if forecast is not None else now.date()
    stage = stage_for(field, on_date)
    threshold = threshold_for(field, on_date)
    if threshold is None:
        line = TraceLine("threshold", f"{crop_en}: nothing left for frost to damage at this stage.",
                         f"{crop_hi}: इस अवस्था में पाले से नुकसान का डर नहीं।")
        return Decision(NOT_AT_RISK, None, None, None, False, (line,), stage=stage)

    if forecast is None:
        return _stale("no forecast arrived", "मौसम का अनुमान नहीं मिला", threshold)
    if now - forecast.issued_at > MAX_FORECAST_AGE:
        return _stale("the forecast is more than 12 hours old",
                      "मौसम का अनुमान 12 घंटे से पुराना है", threshold)
    summary = summarise(forecast)
    if summary is None:
        return _stale("the forecast has too many missing hours",
                      "मौसम के अनुमान में कई घंटे ग़ायब हैं", threshold)

    learning = memory.n < MIN_CLEAR_NIGHTS
    score = summary.score
    # Slide between the place's two gaps by how radiative the night is.
    gap = memory.gap_other_mean + (memory.gap_clear_mean - memory.gap_other_mean) * score
    if field.low_lying:
        gap += LOW_LYING_EXTRA * score
    mean = summary.forecast_min - gap
    # The gaps were measured against day-before forecasts, so their spread already
    # holds a typical forecast error (`error_sd`). Only an unusually uncertain
    # live forecast, shown by a wide ensemble, adds to it.
    sd = max(memory.gap_other_sd + (memory.gap_clear_sd - memory.gap_other_sd) * score, MIN_SD)
    if learning:
        sd = max(sd, PRIOR_MIN_SD)  # a place not yet learned is held loosely on any night
    if len(forecast.member_minima) >= 2:
        ensemble_sd = pstdev(forecast.member_minima)
        if ensemble_sd > error_sd:
            sd = math.sqrt(sd**2 + ensemble_sd**2 - error_sd**2)
    probability = _normal_cdf((threshold - mean) / sd)
    state = band(probability)
    capped = False
    if learning and state == CALL and summary.forecast_min > threshold + LEARNING_MARGIN:
        state, capped = HEADS_UP, True

    estimate = Estimate(round(summary.forecast_min, 1), round(gap, 2), round(mean, 2),
                        round(sd, 2), score)
    where_en = place.name_en if place else "This place"
    where_hi = place.name_hi if place else "यह जगह"
    low, high = mean - sd, mean + sd
    percent = round(probability * 100)
    if fog_share(summary.rh_peak) >= 0.5:
        night_en = (f"The forecast expects fog (humidity up to {summary.rh_peak:.0f}%). "
                    "Fog blankets the ground, so the clear-night gap is not used.")
        night_hi = (f"अनुमान में कोहरा है (नमी {summary.rh_peak:.0f}% तक)। कोहरा ज़मीन को ढक लेता है, "
                    "इसलिए साफ़ रात वाला फ़र्क़ नहीं घटाया गया।")
    elif score >= 0.6:
        night_en = (f"Clear sky ({summary.mean_cloud:.0f}% cloud) and light wind "
                    f"({summary.mean_wind:.0f} km/h): a frost-type night.")
        night_hi = (f"आसमान साफ़ ({summary.mean_cloud:.0f}% बादल), हवा धीमी "
                    f"({summary.mean_wind:.0f} किमी/घंटा): पाले वाली रात।")
    else:
        night_en = (f"Cloud {summary.mean_cloud:.0f}%, wind {summary.mean_wind:.0f} km/h: "
                    "the ground will not lose much heat.")
        night_hi = (f"बादल {summary.mean_cloud:.0f}%, हवा {summary.mean_wind:.0f} किमी/घंटा: "
                    "ज़मीन ज़्यादा ठंडी नहीं होगी।")
    if learning and memory.n:
        nights_en = "night" if memory.n == 1 else "nights"
        gap_en = (f"Only {memory.n} clear, calm {nights_en} measured here so far: about "
                  f"{gap:.1f}°C below the forecast, held loosely.")
        gap_hi = (f"यहाँ अभी तक सिर्फ़ {memory.n} साफ़, शांत रात नापी गई: अनुमान से करीब "
                  f"{gap:.1f}°C नीचे, पक्का नहीं।")
    elif memory.place_id == ASSUMED:
        gap_en = (f"No place had been measured yet. Using a starting assumption: "
                  f"{gap:.1f}°C below the forecast, held loosely.")
        gap_hi = (f"तब तक कोई जगह नापी नहीं गई थी। शुरुआती मान लिया: "
                  f"अनुमान से {gap:.1f}°C नीचे, पक्का नहीं।")
    elif learning:
        gap_en = (f"No record for this place yet. Using the average of measured places: "
                  f"{gap:.1f}°C below the forecast, held loosely.")
        gap_hi = (f"इस जगह का रिकॉर्ड अभी नहीं है। नापी हुई जगहों का औसत लिया: "
                  f"अनुमान से {gap:.1f}°C नीचे।")
    elif score >= 0.5:
        gap_en = (f"{where_en} falls about {gap:.1f}°C below the forecast on a night like this "
                  f"({memory.n} clear, calm nights measured).")
        gap_hi = (f"{where_hi} में ऐसी रात पारा अनुमान से करीब {gap:.1f}°C नीचे जाता है "
                  f"({memory.n} साफ़, शांत रातें नापी गईं)।")
    elif memory.n_other:
        gap_en = (f"{where_en} falls about {gap:.1f}°C below the forecast on a night like this "
                  f"({memory.n_other} cloudy or windy nights measured).")
        gap_hi = (f"{where_hi} में ऐसी रात पारा अनुमान से करीब {gap:.1f}°C नीचे जाता है "
                  f"({memory.n_other} बादल या हवा वाली रातें नापी गईं)।")
    else:
        gap_en = (f"{where_en} has no night like this on record. Using {gap:.1f}°C below the "
                  f"forecast, mostly from other measured places.")
        gap_hi = (f"{where_hi} में ऐसी रात का रिकॉर्ड नहीं है। अनुमान से {gap:.1f}°C नीचे माना, "
                  f"ज़्यादातर दूसरी नापी हुई जगहों से।")
    band_en = f"Chance of reaching that: {percent}%. Decision: {state}."
    band_hi = f"वहाँ तक गिरने की संभावना: {percent}%। फ़ैसला: {STATE_HI[state]}।"
    if capped:
        band_en += " Held to a heads-up because this place has not been measured enough yet."
        band_hi += " जगह अभी पूरी नापी नहीं गई, इसलिए सिर्फ़ सावधान किया।"
    trace = (
        TraceLine("night", night_en, night_hi),
        TraceLine("forecast",
                  f"The later analysis of that night's weather, not a forecast, gives a low of "
                  f"{summary.forecast_min:.1f}°C." if hindsight else
                  f"The weather forecast says a low of {summary.forecast_min:.1f}°C.",
                  f"उस रात के मौसम का बाद का विश्लेषण (अनुमान नहीं): कम से कम "
                  f"{summary.forecast_min:.1f}°C।" if hindsight else
                  f"मौसम का अनुमान: कम से कम {summary.forecast_min:.1f}°C।"),
        TraceLine("gap", gap_en, gap_hi),
        TraceLine("estimate",
                  f"Likely low at the field: {mean:.1f}°C (between {low:.1f} and {high:.1f}).",
                  f"खेत पर अंदाज़न {mean:.1f}°C ({low:.1f} से {high:.1f} के बीच)।"),
        TraceLine("threshold",
                  f"{crop_en} are hurt when the air falls to {threshold:g}°C or below.",
                  f"{crop_hi} को {threshold:g}°C या नीचे नुकसान होता है।"),
        TraceLine("band", band_en, band_hi),
    )
    return Decision(state, round(probability, 3), estimate, threshold, learning, trace,
                    summary=summary, stage=stage)
