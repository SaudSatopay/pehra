import { expect, test } from 'vitest'
import { PLACES } from '../data/places'
import { SPOKEN } from './spoken'
import spokenJson from './spoken.hi.json'
import { STRINGS } from './strings'

const screens = import.meta.glob('../screens/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

test('the clip list is the Hindi words of every spoken label and place, up to date', () => {
  expect(spokenJson).toEqual({
    ...Object.fromEntries(SPOKEN.map((key) => [key, STRINGS.hi[key]])),
    ...Object.fromEntries(PLACES.map((place) => [`place.${place.id}`, place.name_hi])),
  })
})

test('every label a screen says aloud by name has a clip', () => {
  const said = new Set<string>()
  for (const [name, code] of Object.entries(screens)) {
    if (name.includes('.test.')) continue
    for (const match of code.matchAll(/\bsay\('([^']+)'/g)) said.add(match[1])
  }
  expect(said.size).toBeGreaterThan(5)
  expect([...said].filter((key) => !SPOKEN.includes(key as never))).toEqual([])
})

test('spoken labels have no blanks to fill, so one recording serves every farmer', () => {
  expect(SPOKEN.filter((key) => /\{\w+\}/.test(STRINGS.hi[key]))).toEqual([])
})
