import { expect, test } from 'vitest'

const sources = import.meta.glob('./*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

test('screens exist to be checked', () => {
  expect(Object.keys(sources).filter((name) => !name.includes('.test.')).length).toBeGreaterThan(0)
})

test('no screen carries text typed straight into it', () => {
  const found: string[] = []
  for (const [name, raw] of Object.entries(sources)) {
    if (name.includes('.test.')) continue
    const code = stripComments(raw)
    for (const match of code.matchAll(/>([^<>{}]*\p{L}[^<>{}]*)<\//gu)) {
      found.push(`${name}: "${match[1].trim()}"`)
    }
    for (const match of code.matchAll(/\b(?:aria-label|alt|title|placeholder)="([^"]*\p{L}[^"]*)"/gu)) {
      found.push(`${name}: attribute "${match[1]}"`)
    }
  }
  expect(found).toEqual([])
})
