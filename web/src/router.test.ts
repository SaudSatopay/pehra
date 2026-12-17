import { expect, test } from 'vitest'
import { href, parseRoute } from './router'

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
  expect(parseRoute('#/proof/extra')).toEqual({ name: 'missing' })
})
