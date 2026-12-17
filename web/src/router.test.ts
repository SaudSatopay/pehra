import { expect, test } from 'vitest'
import { farmerPage, href, parseRoute } from './router'

test('an empty address is the landing page', () => {
  expect(parseRoute('')).toEqual({ name: 'landing' })
  expect(parseRoute('#/')).toEqual({ name: 'landing' })
})

test('a night address carries its id', () => {
  expect(parseRoute(href.night('fatehpur-2026-12-13'))).toEqual({ name: 'night', id: 'fatehpur-2026-12-13' })
  expect(parseRoute(href.night())).toEqual({ name: 'night', id: null })
})

test('an unknown address is reported as missing, not shown as the landing page', () => {
  expect(parseRoute('#/tonight/abc/def')).toEqual({ name: 'missing' })
  expect(parseRoute('#/tonight')).toEqual({ name: 'missing' })
  expect(parseRoute('#/proof/extra')).toEqual({ name: 'missing' })
})

test('a farmer’s page is opened by its personal link', () => {
  expect(parseRoute(href.tonight('k7Qa-9xZ'))).toEqual({ name: 'tonight', token: 'k7Qa-9xZ' })
})

test('enrolment and the helper’s register carry the helper’s key; the public register has none', () => {
  expect(parseRoute(href.enrol('key-1'))).toEqual({ name: 'enrol', key: 'key-1' })
  expect(parseRoute('#/enrol')).toEqual({ name: 'enrol', key: null })
  expect(parseRoute(href.register('key-1'))).toEqual({ name: 'register', key: 'key-1' })
  expect(parseRoute(href.register())).toEqual({ name: 'register', key: null })
})

test('a farmer page is one of the pages that speaks Hindi first', () => {
  expect(farmerPage(parseRoute(href.tonight('abc')))).toBe(true)
  expect(farmerPage(parseRoute(href.enrol('key')))).toBe(true)
  expect(farmerPage(parseRoute(href.register()))).toBe(false)
  expect(farmerPage(parseRoute(href.proof))).toBe(false)
})
