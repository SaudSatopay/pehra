/* Where one night's numbers sit on the cloth.
   Across: 4 PM at the left edge to 9 AM at the right. Down: warm at the top, and the crop's
   danger temperature exactly on the edge of the field band. The last few degrees above danger
   get most of the height, because that is where the night is decided. */

import type { Replay } from '../data/types'
import { monotone } from '../film/scale'

export const MINUTES = 17 * 60
export const SKY_TOP = 0.15
export const FIELD_TOP = 0.78
const LEFT = 0.05
const RIGHT = 0.95
const KNEE_DEGREES = 8 // the stretch above danger that is drawn large
const KNEE_SHARE = 0.3 // of the sky's height given to everything warmer than that

export type Sample = {
  forecast: number | null
  analysis: number | null
  estimate: number | null
  low: number | null
  high: number | null
}

type Line = [minutes: number, value: number][]

function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const tail = 0.3989423 * Math.exp((-z * z) / 2) *
    t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return z >= 0 ? 1 - tail : tail
}

export function nightGeometry(replay: Replay) {
  const startMs = Date.parse(replay.hours[0].time)
  const minutesOf = (iso: string) => (Date.parse(iso) - startMs) / 60000
  const threshold = replay.decision.threshold ?? 2
  const knee = threshold + KNEE_DEGREES
  const seen = replay.hours.flatMap((hour) => [hour.forecast, hour.analysis, hour.estimate, hour.high])
    .filter((value): value is number => value !== null)
  const top = Math.max(knee + 4, ...seen) + 0.5
  const span = FIELD_TOP - SKY_TOP
  const kneeY = SKY_TOP + span * KNEE_SHARE

  /** Height on the cloth for a temperature, as a share of the cloth's height. */
  function y(temperature: number): number {
    if (temperature >= knee) return SKY_TOP + ((top - temperature) / (top - knee)) * (kneeY - SKY_TOP)
    return kneeY + ((knee - temperature) / (knee - threshold)) * (FIELD_TOP - kneeY)
  }

  const x = (minutes: number) => LEFT + (minutes / MINUTES) * (RIGHT - LEFT)

  const points = replay.hours.map((hour) => ({ minutes: minutesOf(hour.time), hour }))

  const line = (key: keyof Sample): Line =>
    points.filter((point) => point.hour[key] !== null).map((point) => [point.minutes, point.hour[key] as number])

  // Between the hours, values are read off the same smooth curve the picture draws through
  // them (src/film/scale.ts): it passes through every hour's value and never beyond its neighbours.
  const curves = {
    forecast: monotone(line('forecast')),
    analysis: monotone(line('analysis')),
    estimate: monotone(line('estimate')),
    low: monotone(line('low')),
    high: monotone(line('high')),
  }

  function at(minutes: number): Sample {
    const clamped = Math.min(MINUTES, Math.max(0, minutes))
    return {
      forecast: curves.forecast.valueAt(clamped),
      analysis: curves.analysis.valueAt(clamped),
      estimate: curves.estimate.valueAt(clamped),
      low: curves.low.valueAt(clamped),
      high: curves.high.valueAt(clamped),
    }
  }

  const minTime = replay.decision.summary?.min_time
  const stationAt = replay.station && minTime
    ? { minutes: minutesOf(minTime), value: replay.station.value }
    : null

  return {
    top,
    threshold,
    skyTop: SKY_TOP,
    fieldTop: FIELD_TOP,
    x,
    y,
    at,
    /** Clock hour for the cloth's colour: 17.5 is 5:30 PM, 3 is 3 AM. */
    clockAt: (minutes: number) => (16 + minutes / 60) % 24,
    timeAt: (minutes: number) => startMs + minutes * 60000,
    /** How far down the sky the cold has come: 0 at the top, 1 on the edge of the field. */
    frostAt(minutes: number): number {
      const { estimate } = at(minutes)
      return estimate === null ? 0 : Math.max(0, (y(estimate) - SKY_TOP) / span)
    },
    /** The chance, at this hour, that the field is at or below its danger temperature. */
    fieldFrostAt(minutes: number): number {
      const { estimate, low, high } = at(minutes)
      if (estimate === null || low === null || high === null) return 0
      return normalCdf((threshold - estimate) / Math.max(0.5, (high - low) / 2))
    },
    series: { forecast: line('forecast'), analysis: line('analysis'), estimate: line('estimate'), low: line('low'), high: line('high') },
    stationAt,
  }
}

export type NightGeometry = ReturnType<typeof nightGeometry>
