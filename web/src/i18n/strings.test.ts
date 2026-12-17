import { expect, test } from 'vitest'
import { STRINGS, t } from './strings'

test('every key exists in both languages', () => {
  const en = Object.keys(STRINGS.en).sort()
  const hi = Object.keys(STRINGS.hi).sort()
  expect(en.length).toBeGreaterThan(10)
  expect(hi).toEqual(en)
})

test('no string is left empty', () => {
  for (const lang of ['en', 'hi'] as const) {
    for (const [key, value] of Object.entries(STRINGS[lang])) {
      expect(value.trim(), `${lang}.${key}`).not.toBe('')
    }
  }
})

test('Hindi strings are written in Devanagari', () => {
  for (const [key, value] of Object.entries(STRINGS.hi)) {
    expect(/[\u0900-\u097F]/.test(value), `hi.${key} = ${value}`).toBe(true)
  }
})

test('t fills in named slots', () => {
  expect(t('night.of', 'en', { date: '13 Dec' })).toContain('13 Dec')
  expect(t('night.of', 'hi', { date: '13 दिसंबर' })).toContain('13 दिसंबर')
})

test('the frost word is पाला and never कोहरा', () => {
  const all = Object.values(STRINGS.hi).join(' ')
  expect(all).toContain('पाला')
  expect(all).not.toMatch(/कोहर/)
})
