import { expect, test } from 'vitest'
import { FIRST_NIGHT, loadReplay } from '../data/replays'
import type { Replay } from '../data/types'
import { growField } from './field'
import { growFrost } from './frost'
import { frameFor, monotone, nightScale } from './scale'

const replay = loadReplay(FIRST_NIGHT) as Replay

test('the curve passes through every hour’s value and never goes beyond its neighbours', () => {
  const line = replay.hours.map((h, i) => [i * 60, h.estimate as number] as [number, number])
  const curve = monotone(line)
  for (const [m, v] of line) expect(curve.valueAt(m)).toBeCloseTo(v, 6)
  for (let i = 1; i < line.length; i++) {
    const lo = Math.min(line[i - 1][1], line[i][1])
    const hi = Math.max(line[i - 1][1], line[i][1])
    for (let k = 1; k < 10; k++) {
      const v = curve.valueAt(line[i - 1][0] + k * 6)!
      expect(v).toBeGreaterThanOrEqual(lo - 1e-9)
      expect(v).toBeLessThanOrEqual(hi + 1e-9)
    }
  }
})

test('the scale is true: equal degrees take equal heights, and danger sits on the field’s edge', () => {
  const box = frameFor(1280, 800)
  const scale = nightScale(replay, box)
  expect(scale.y(scale.threshold)).toBeCloseTo(box.danger, 6)
  expect(scale.y(5) - scale.y(6)).toBeCloseTo(scale.y(10) - scale.y(11), 6)
  expect(scale.x(0)).toBeCloseTo(box.left, 6)
})

test('the estimate passes the danger line in the small hours, and the thermometer is read at 7 AM', () => {
  const scale = nightScale(replay, frameFor(360, 740))
  const crossing = scale.crossing(scale.estimate, scale.threshold)!
  expect(crossing / 60 + 16).toBeGreaterThan(29) // after 5 AM
  expect(crossing / 60 + 16).toBeLessThan(31) // before 7 AM
  expect(scale.station?.minutes).toBe(15 * 60)
})

test('the same night always grows the same field and the same frost', () => {
  const box = frameFor(360, 740)
  const a = growFrost(growField(box, 1913, false).seeds, 2026)
  const b = growFrost(growField(box, 1913, false).seeds, 2026)
  expect(a.count).toBeGreaterThan(200)
  expect(a.count).toBe(b.count)
  expect(Array.from(a.needles.slice(0, 14))).toEqual(Array.from(b.needles.slice(0, 14)))
})
