import { expect, test } from 'vitest'
import { loadReplay } from '../data/replays'
import { MINUTES, nightGeometry } from './geometry'

const frost = nightGeometry(loadReplay('fatehpur-2026-12-13')!)
const replayHour = (index: number) => loadReplay('fatehpur-2026-12-13')!.hours[index]
const mild = nightGeometry(loadReplay('fatehpur-2026-12-12')!)
const hindsight = nightGeometry(loadReplay('jalandhar-2023-01-16')!)

test('the night runs from 4 PM to 9 AM', () => {
  expect(MINUTES).toBe(17 * 60)
  expect(frost.clockAt(0)).toBe(16)
  expect(frost.clockAt(90)).toBe(17.5)
  expect(frost.clockAt(MINUTES)).toBe(9)
  expect(frost.x(0)).toBeLessThan(frost.x(MINUTES))
})

test('the danger temperature sits exactly on the edge of the field', () => {
  expect(frost.y(frost.threshold)).toBeCloseTo(frost.fieldTop, 6)
  expect(frost.y(frost.threshold - 1)).toBeGreaterThan(frost.fieldTop)
  expect(frost.y(frost.top)).toBeCloseTo(frost.skyTop, 6)
})

test('values between the hours are read off the drawn curve: through each hour, never beyond its neighbours', () => {
  const five = frost.at(13 * 60)
  const six = frost.at(14 * 60)
  const between = frost.at(13 * 60 + 30)
  for (const key of ['estimate', 'forecast'] as const) {
    expect(between[key]!).toBeGreaterThanOrEqual(Math.min(five[key]!, six[key]!))
    expect(between[key]!).toBeLessThanOrEqual(Math.max(five[key]!, six[key]!))
  }
  const hour = replayHour(13)
  expect(five.estimate).toBeCloseTo(hour.estimate!, 6)
  expect(five.forecast).toBeCloseTo(hour.forecast!, 6)
})

test('on the frost night the cold reaches the field and most of it turns white', () => {
  const coldest = Math.max(...Array.from({ length: 205 }, (_, i) => frost.frostAt(i * 5)))
  const white = Math.max(...Array.from({ length: 205 }, (_, i) => frost.fieldFrostAt(i * 5)))
  expect(coldest).toBeGreaterThan(1)
  expect(white).toBeGreaterThan(0.5)
})

test('on the mild night the cold stops short and the field stays dark', () => {
  const coldest = Math.max(...Array.from({ length: 205 }, (_, i) => mild.frostAt(i * 5)))
  const white = Math.max(...Array.from({ length: 205 }, (_, i) => mild.fieldFrostAt(i * 5)))
  expect(coldest).toBeLessThan(0.95)
  expect(white).toBeLessThan(0.1)
})

test('the frost front is drawn at the height of the estimate itself', () => {
  const now = frost.at(12 * 60)
  const front = frost.skyTop + frost.frostAt(12 * 60) * (frost.fieldTop - frost.skyTop)
  expect(front).toBeCloseTo(frost.y(now.estimate!), 6)
})

test('a hindsight night has no forecast line but still has an estimate', () => {
  const dawn = hindsight.at(14 * 60)
  expect(dawn.forecast).toBeNull()
  expect(dawn.analysis).not.toBeNull()
  expect(dawn.estimate).not.toBeNull()
  expect(hindsight.series.forecast).toEqual([])
  expect(hindsight.series.analysis.length).toBeGreaterThan(10)
})

test('the thermometer reading is placed at the coldest hour of the night', () => {
  expect(frost.stationAt).not.toBeNull()
  expect(frost.stationAt!.minutes).toBeGreaterThan(11 * 60)
  expect(frost.stationAt!.minutes).toBeLessThan(16 * 60)
  expect(mild.stationAt!.value).toBe(7.3)
  expect(hindsight.stationAt).toBeNull()
})
