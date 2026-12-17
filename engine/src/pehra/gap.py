"""A place's memory: how far its thermometer falls below the forecast.

The gap is forecast minimum minus station minimum, both at screen height. It is
the weather model's local error and nothing else. Each place has two: one for
clear, calm nights, when cold air settles and cold pockets such as Fatehpur
fall far below the grid, and one for every other night.

Both are measured against day-before forecasts, so their spread already
contains the forecast's own error. It must not be added again.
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
# Fewer clear, calm nights than this and a place is still being learned: its own gap is
# used, but held as loosely as the prior, and it cannot raise a confident call.
MIN_CLEAR_NIGHTS = 3
FALLBACK_PRIOR = (3.0, 2.5)  # used only when nothing at all has been calibrated
ASSUMED = "assumed"  # the place id of a memory built from FALLBACK_PRIOR alone
MIN_OTHER_NIGHTS = 3  # fewer cloudy or windy nights than this and the place borrows the pool's
FALLBACK_OTHER = (0.5, 1.5)


@dataclass(frozen=True)
class PlaceMemory:
    place_id: str
    lat: float
    lon: float
    gap_clear_mean: float
    gap_clear_sd: float
    n: int  # clear, calm nights behind the numbers; 0 means "learning"
    gap_other_mean: float = FALLBACK_OTHER[0]  # cloudy or windy nights
    gap_other_sd: float = FALLBACK_OTHER[1]
    n_other: int = 0


def _spread(values: list[float]) -> float:
    return max(stdev(values), MIN_SD) if len(values) >= 2 else SINGLE_NIGHT_SD


def fit_memory(pairs: Iterable[tuple[NightForecast, StationNight]],
               places: dict[str, Place]) -> dict[str, PlaceMemory]:
    """Learn each place's gaps from (day-before forecast, station reading) pairs."""
    clear: dict[str, list[float]] = defaultdict(list)
    other: dict[str, list[float]] = defaultdict(list)
    seen: set[tuple[str, object]] = set()
    for forecast, station in pairs:
        key = (forecast.place_id, station.morning_of)
        summary = summarise(forecast)
        if summary is None or key in seen:
            continue
        seen.add(key)
        bucket = clear if is_clear_calm(summary) else other
        bucket[forecast.place_id].append(summary.forecast_min - station.minimum_c)

    own_other = {p: v for p, v in other.items() if len(v) >= MIN_OTHER_NIGHTS}
    if own_other:
        pooled_other = (fmean(fmean(v) for v in own_other.values()),
                        fmean(_spread(v) for v in own_other.values()))
    else:
        pooled_other = FALLBACK_OTHER

    memories = {}
    for place_id, values in clear.items():
        place = places[place_id]
        if place_id in own_other:
            cloudy = own_other[place_id]
            other_mean, other_sd, n_other = fmean(cloudy), _spread(cloudy), len(cloudy)
        else:
            (other_mean, other_sd), n_other = pooled_other, 0
        memories[place_id] = PlaceMemory(
            place_id, place.lat, place.lon, round(fmean(values), 2), round(_spread(values), 2),
            len(values), round(other_mean, 2), round(other_sd, 2), n_other,
        )
    return memories


def prior_memory(memories: dict[str, PlaceMemory]) -> PlaceMemory:
    """What to assume about a place nobody has measured: the pooled gap, held loosely."""
    means = [m.gap_clear_mean for m in memories.values()]
    if not means:  # nothing measured yet: a starting assumption, set by hand
        mean, spread = FALLBACK_PRIOR
        other_mean, other_sd = FALLBACK_OTHER
        return PlaceMemory(ASSUMED, 0.0, 0.0, mean, spread, 0, other_mean, other_sd, 0)
    else:
        mean = fmean(means)
        spread = max(pstdev(means) if len(means) >= 2 else 0.0, PRIOR_MIN_SD)
        other_mean = fmean(m.gap_other_mean for m in memories.values())
        other_sd = max(fmean(m.gap_other_sd for m in memories.values()), FALLBACK_OTHER[1])
    return PlaceMemory("prior", 0.0, 0.0, round(mean, 2), round(spread, 2), 0,
                       round(other_mean, 2), round(other_sd, 2), 0)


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
