import { expect, test } from 'vitest'
import { clock, degrees, longDate } from './format'

test('dates read naturally in both languages and keep Western digits', () => {
  expect(longDate('2026-12-13', 'en')).toBe('13 December 2026')
  expect(longDate('2026-12-13', 'hi')).toMatch(/^13 दिसंबर 2026$/)
})

test('the clock is India time whatever the device is set to', () => {
  expect(clock('2026-12-13T17:30:00+05:30', 'en').toLowerCase()).toBe('5:30 pm')
  expect(clock('2026-12-14T00:00:00Z', 'en').toLowerCase()).toBe('5:30 am')
})

test('temperatures use a true minus sign and never show minus zero', () => {
  expect(degrees(-0.4)).toBe('\u22120.4')
  expect(degrees(7.94)).toBe('7.9')
  expect(degrees(-0.04)).toBe('0.0')
  expect(degrees(-1.2, 0)).toBe('\u22121')
})

test('in Hindi the clock names the part of the day instead of AM and PM', () => {
  expect(clock('2026-12-13T17:30:00+05:30', 'hi')).toBe('शाम 5:30')
  expect(clock('2026-12-14T02:00:00+05:30', 'hi')).toBe('रात 2:00')
  expect(clock('2026-12-14T07:00:00+05:30', 'hi')).toBe('सुबह 7:00')
  expect(clock('2026-12-14T12:15:00+05:30', 'hi')).toBe('दोपहर 12:15')
  expect(clock('2026-12-14T00:00:00+05:30', 'hi')).toBe('रात 12:00')
})
