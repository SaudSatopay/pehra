/* Where one night's numbers stand on the film's picture: a true scale, nothing bent.
   Across: 4 PM at the left to 9 AM at the right. Down: degrees, evenly spaced, with the crop's
   danger temperature on the line where the field begins. */

import type { Replay } from '../data/types'
import { Ink, placeLineLabel, sample } from './labels'
import type { Mark, Placed, Rect } from './labels'

export const NIGHT_MINUTES = 17 * 60

export type Box = {
  width: number
  height: number
  left: number // 4 PM
  right: number // 9 AM
  top: number // the warmest degree drawn
  danger: number // the danger line: where the field begins
  soil: number // the ground the crop stands in
}

export type Series = [minutes: number, value: number][]

/** The picture's frame for a stage of this size. The film keeps a phone's top for its words;
    the instrument (one night, scrubbed by hand) gives the chart the whole height. */
export function frameFor(width: number, height: number, mode: 'film' | 'instrument' = 'film'): Box {
  const wide = width >= 900
  const left = wide ? Math.max(56, width * 0.06) : 22
  const right = width - (wide ? Math.max(64, width * 0.07) : 40)
  if (mode === 'instrument') {
    return { width, height, left, right, top: height * 0.2, danger: height * 0.72, soil: height * 0.9 }
  }
  return {
    width,
    height,
    left,
    right,
    top: height * (wide ? 0.17 : 0.47),
    danger: height * (wide ? 0.72 : 0.795),
    soil: height * (wide ? 0.93 : 0.935),
  }
}

export function nightScale(replay: Replay, box: Box) {
  const start = Date.parse(replay.hours[0].time)
  const minutesOf = (iso: string) => (Date.parse(iso) - start) / 60000
  const threshold = replay.decision.threshold ?? 2
  const seen = replay.hours.flatMap((hour) => [hour.forecast, hour.analysis, hour.high])
    .filter((value): value is number => value !== null)
  const warmest = Math.ceil(Math.max(...seen) + 0.5)
  const perDegree = (box.danger - box.top) / (warmest - threshold)

  const x = (minutes: number) => box.left + (minutes / NIGHT_MINUTES) * (box.right - box.left)
  const y = (degrees: number) => box.danger - (degrees - threshold) * perDegree

  const series = (key: 'forecast' | 'analysis' | 'estimate' | 'low' | 'high'): Series =>
    replay.hours
      .filter((hour) => hour[key] !== null)
      .map((hour) => [minutesOf(hour.time), hour[key] as number])

  /** The first minute a series falls to `degrees` or below, or null if it never does. */
  function crossing(line: Series, degrees: number): number | null {
    for (let i = 1; i < line.length; i++) {
      const [m0, v0] = line[i - 1]
      const [m1, v1] = line[i]
      if (v0 > degrees && v1 <= degrees) return m0 + ((v0 - degrees) / (v0 - v1)) * (m1 - m0)
    }
    return null
  }

  const minTime = replay.decision.summary?.min_time
  const station = replay.station && minTime ? { minutes: minutesOf(minTime), value: replay.station.value } : null
  const forecastSeries = series('forecast')
  const lines = {
    forecast: monotone(forecastSeries.length ? forecastSeries : series('analysis')),
    estimate: monotone(series('estimate')),
    low: monotone(series('low')),
    high: monotone(series('high')),
  }

  return {
    box,
    threshold,
    warmest,
    perDegree,
    x,
    y,
    crossing,
    start,
    lines,
    estimate: series('estimate'),
    hindsight: forecastSeries.length === 0,
    station,
  }
}

export type NightScale = ReturnType<typeof nightScale>

/** The picture's lines as ink that words must keep clear of: the forecast, Pehra's estimate
    over its shadow, the edges of its range, and the danger line across the whole width. */
export function inkOf(scale: NightScale): Ink {
  const { x, y, lines, box } = scale
  const along = (line: ReturnType<typeof monotone>) =>
    line.domain[1] > line.domain[0] ? sample(line.valueAt, x, y, line.domain[0], line.domain[1], 5) : []
  return new Ink()
    .line(along(lines.forecast), 2, 'forecast')
    .line(along(lines.estimate), 5, 'estimate')
    .line(along(lines.high), 1.5, 'high')
    .line(along(lines.low), 1.5, 'low')
    .line([[0, box.danger], [box.width, box.danger]], 1.5, 'danger')
}

/** How the two lines are named on a picture: their words, where along the night each name
    would rather sit, which side of Pehra's range its name takes, and the room it may use. */
export type Naming = {
  forecast: string
  estimate: string
  prefer: { forecast: number; estimate: number }
  estimateSide: 'above' | 'below'
  bounds: Rect
}

/** Names the forecast and Pehra's estimate where each name touches no line, mark or word. */
export function nameLines(scale: NightScale, ink: Ink, naming: Naming, more: (Mark | null)[] = []):
  { forecast: Placed | null; estimate: Placed | null } {
  const { x, y } = scale
  const at = (line: ReturnType<typeof monotone>) => (m: number) =>
    m < line.domain[0] || m > line.domain[1] ? null : y(line.valueAt(m) ?? 0)
  const { forecast, estimate, high, low } = scale.lines
  const edge = (pick: typeof Math.min) => (m: number) => {
    const values = [at(estimate)(m), at(high)(m), at(low)(m)].filter((v): v is number => v !== null)
    return values.length ? pick(...values) : null
  }
  const forecastName = placeLineLabel(
    { text: naming.forecast, size: 13, weight: 500, upper: at(forecast), lower: at(forecast), side: 'above',
      prefer: naming.prefer.forecast, own: ['forecast'] },
    ink, x, naming.bounds, forecast.domain, more,
  )
  const estimateName = placeLineLabel(
    { text: naming.estimate, size: 13, weight: 500, upper: edge(Math.min), lower: edge(Math.max), side: naming.estimateSide,
      prefer: naming.prefer.estimate, own: ['estimate', 'high', 'low'] },
    ink, x, naming.bounds, estimate.domain, [...more, forecastName?.rect ?? null],
  )
  return { forecast: forecastName, estimate: estimateName }
}

/** A smooth line through a night's hourly values that never overshoots them (monotone cubic,
    after Fritsch and Carlson): the curve never shows a temperature the data does not hold, and
    the value read off it at any minute is the value the line is drawn through. */
export function monotone(line: Series) {
  const n = line.length
  const dx: number[] = []
  const slope: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(line[i + 1][0] - line[i][0])
    slope.push((line[i + 1][1] - line[i][1]) / dx[i])
  }
  const tangent: number[] = n > 1 ? [slope[0]] : [0]
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) tangent.push(0)
    else {
      const w1 = 2 * dx[i] + dx[i - 1]
      const w2 = dx[i] + 2 * dx[i - 1]
      tangent.push((w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]))
    }
  }
  if (n > 1) tangent.push(slope[n - 2])

  function valueAt(minutes: number): number | null {
    if (n === 0) return null
    if (minutes <= line[0][0]) return line[0][1]
    if (minutes >= line[n - 1][0]) return line[n - 1][1]
    let i = 0
    while (i < n - 2 && minutes > line[i + 1][0]) i++
    const h = dx[i]
    const s = (minutes - line[i][0]) / h
    const [, y0] = line[i]
    const [, y1] = line[i + 1]
    const h00 = 2 * s ** 3 - 3 * s ** 2 + 1
    const h10 = s ** 3 - 2 * s ** 2 + s
    const h01 = -2 * s ** 3 + 3 * s ** 2
    const h11 = s ** 3 - s ** 2
    return h00 * y0 + h10 * h * tangent[i] + h01 * y1 + h11 * h * tangent[i + 1]
  }

  /** The SVG path through the line, placed by x and y (both straight maps, so the curve keeps). */
  function path(x: (m: number) => number, y: (v: number) => number, move = true): string {
    if (n === 0) return ''
    const f = (v: number) => Math.round(v * 10) / 10
    let d = `${move ? 'M' : 'L'}${f(x(line[0][0]))},${f(y(line[0][1]))}`
    for (let i = 0; i < n - 1; i++) {
      const [m0, v0] = line[i]
      const [m1, v1] = line[i + 1]
      const h = dx[i] / 3
      d += `C${f(x(m0 + h))},${f(y(v0 + tangent[i] * h))} ${f(x(m1 - h))},${f(y(v1 - tangent[i + 1] * h))} ${f(x(m1))},${f(y(v1))}`
    }
    return d
  }

  /** The minutes the line is drawn over: from its first value to its last. */
  const domain: [number, number] = n ? [line[0][0], line[n - 1][0]] : [0, 0]

  return { valueAt, path, domain }
}
