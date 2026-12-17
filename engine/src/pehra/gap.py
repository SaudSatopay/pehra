"""A place's memory: how far its thermometer falls below the forecast.

The gap is forecast minimum minus station minimum, both at screen height, on
clear and calm nights. It is the weather model's local error and nothing else.
Cold pockets such as Fatehpur have a large one; other places have almost none.
"""

from __future__ import annotations

import math
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from statistics import fmean, pstdev, stdev

from pehra.models import NightForecast, Place, StationNight
from pehra.night import is_clear_calm, summarise, window_min

NEARBY_KM = 40.0  # a field borrows the memory of a calibrated place this close
MIN_SD = 1.0  # a few agreeing nights do not make a certainty
SINGLE_NIGHT_SD = 2.0
PRIOR_MIN_SD = 2.0
FALLBACK_PRIOR = (3.0, 2.5)  # used only when nothing at all has been calibrated


@dataclass(frozen=True)
class PlaceMemory:
    place_id: str
    lat: float
    lon: float
    gap_clear_mean: float
    gap_clear_sd: float
    n: int  # clear, calm nights behind the numbers; 0 means "learning"


def fit_memory(pairs: Iterable[tuple[NightForecast, StationNight]],
               places: dict[str, Place]) -> dict[str, PlaceMemory]:
    """Learn each place's gap from (day-before forecast, station reading) pairs."""
    gaps: dict[str, list[float]] = defaultdict(list)
    for forecast, station in pairs:
        summary = summarise(forecast)
        if summary is None or not is_clear_calm(summary):
            continue
        gaps[forecast.place_id].append(summary.forecast_min - station.minimum_c)
    memories = {}
    for place_id, values in gaps.items():
        spread = max(stdev(values), MIN_SD) if len(values) >= 2 else SINGLE_NIGHT_SD
        place = places[place_id]
        memories[place_id] = PlaceMemory(
            place_id, place.lat, place.lon, round(fmean(values), 2), round(spread, 2), len(values)
        )
    return memories


def prior_memory(memories: dict[str, PlaceMemory]) -> PlaceMemory:
    """What to assume about a place nobody has measured: the pooled gap, held loosely."""
    means = [m.gap_clear_mean for m in memories.values()]
    if not means:
        mean, spread = FALLBACK_PRIOR
    else:
        mean = fmean(means)
        spread = max(pstdev(means) if len(means) >= 2 else 0.0, PRIOR_MIN_SD)
    return PlaceMemory("prior", 0.0, 0.0, round(mean, 2), round(spread, 2), 0)


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = (math.sin((p2 - p1) / 2) ** 2
         + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2)
    return 6371.0 * 2 * math.asin(math.sqrt(a))


def nearest_memory(lat: float, lon: float, memories: dict[str, PlaceMemory]) -> PlaceMemory:
    """The memory of the nearest calibrated place within 40 km, otherwise the prior."""
    best = min(memories.values(), key=lambda m: distance_km(lat, lon, m.lat, m.lon), default=None)
    if best is not None and distance_km(lat, lon, best.lat, best.lon) <= NEARBY_KM:
        return best
    return prior_memory(memories)


def forecast_error_sd(pairs: Iterable[tuple[NightForecast, NightForecast]]) -> float:
    """Typical miss of a day-before forecast against the later analysis, in degrees."""
    misses = []
    for forecast, analysis in pairs:
        predicted, happened = window_min(forecast), window_min(analysis)
        if predicted is not None and happened is not None:
            misses.append(predicted - happened)
    if not misses:
        return 1.0
    return round(math.sqrt(fmean(m * m for m in misses)), 2)
