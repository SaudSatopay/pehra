/* test_contrast_of_essentials_is_at_least_7: everything a farmer must read on the Tonight page
   reaches 7:1 (design 5.8), worked out from the stylesheets themselves and, for the words on
   the cloth, from the cloth's own dyes at every hour the page can show them. */

import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { groundAt, skyBands } from '../cloth/sky'
import type { RGB } from '../cloth/sky'
import { contrast, over, parseColour, screenOver } from './contrast'
import type { RGBA } from './contrast'

// Read from disk: the test setup turns stylesheet imports off.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf-8')
const tokensCss = read('./tokens.css')
const tonightCss = read('../screens/tonight.css')

const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

const TOKENS = Object.fromEntries(
  [...strip(tokensCss).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
)

function resolve(value: string): string {
  return value.replace(/var\((--[\w-]+)\)/g, (_, name: string) => resolve(TOKENS[name] ?? name))
}

/** The declarations of the rule whose selector list is exactly `selector` (the last one wins). */
function rule(selector: string): Record<string, string> {
  const wanted = selector.replace(/\s+/g, ' ').trim()
  const found: Record<string, string> = {}
  for (const m of strip(tonightCss).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].replace(/\s+/g, ' ').trim() !== wanted) continue
    for (const d of m[2].matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;]+)/g)) found[d[1]] = d[2].trim()
  }
  return found
}

function colour(selector: string, property: 'color' | 'background'): RGBA | null {
  const value = rule(selector)[property]
  if (!value || value === 'transparent' || value === 'inherit') return null
  const parsed = parseColour(resolve(value))
  if (!parsed) throw new Error(`cannot read ${property} of ${selector}: ${value}`)
  return parsed
}

const PAGE = colour('.farmer', 'background')!.rgb

/** The opaque colour behind an element: its own background over the page's. */
function ground(selector: string): RGB {
  const own = colour(selector, 'background')
  return own ? over(own, PAGE) : PAGE
}

/* Text and the drawings that carry meaning, each with the element its colour comes from and
   the element whose background it sits on. */
const ESSENTIALS: [what: string, text: string, on: string][] = [
  ['the page’s words', '.farmer', '.farmer'],
  ['listen and the things to do', '.listen, .todo', '.listen'],
  ['the things to do', '.listen, .todo', '.listen, .todo'],
  ['done', '.answer--done', '.answer--done'],
  ['the hand on the tap', '.answer--done .mandana', '.answer--done'],
  ['can’t do it', '.answer--cannot', '.farmer'],
  ['the stamp’s lantern', '.seal', '.farmer'],
  ['the stamp’s words', '.seal p', '.farmer'],
  ['frost this morning', '.leaf--frost', '.leaf--frost'],
  ['the frosted leaf', '.leaf--frost .mandana', '.leaf--frost'],
  ['no frost this morning', '.leaf--green', '.leaf--green'],
  ['the green leaf', '.leaf--green .mandana', '.leaf--green'],
  ['a tap that failed', '.farmer__error', '.farmer__error'],
  ['try again', '.farmer__retry, .farmer__link', '.farmer__retry, .farmer__link'],
  ['what to do about a lost link', '.farmer__do', '.farmer'],
  ['the practice note', '.farmer__practice', '.farmer'],
  ['the note that the news is old', '.farmer__offline', '.farmer'],
  ['how old the news is', '.farmer__offline strong', '.farmer'],
]

test.each(ESSENTIALS)('%s reaches 7:1', (_what, text, on) => {
  const fg = colour(text, 'color')
  expect(fg, `${text} has a colour`).not.toBeNull()
  expect(contrast(over(fg!, ground(on)), ground(on))).toBeGreaterThanOrEqual(7)
})

/* Words on the cloth sit on a pool of deeper dye (the scrim); what shows through it is the sky
   at that hour, from the verdict's top to the field, under the lantern's glow on a call night. */
const KAJAL = parseColour(resolve('var(--kajal)'))!.rgb
const KESAR = parseColour(resolve('var(--kesar)'))!.rgb
const SCRIM = Number(/--scrim\s*:\s*([\d.]+)/.exec(strip(tonightCss))?.[1] ?? 0)
const GLOW = 0.42 // the lantern's light at its brightest (cloth/paint.ts)

function worstOnCloth(text: RGB, hours: number[], lit: boolean): number {
  let worst = Infinity
  for (const hour of hours) {
    const bands = skyBands(hour)
    for (let share = 0.35; share <= 1.0001; share += 0.05) {
      let sky = groundAt(bands, share)
      if (lit) sky = screenOver({ rgb: KESAR, alpha: GLOW }, sky)
      const behind = over({ rgb: KAJAL, alpha: SCRIM }, sky)
      worst = Math.min(worst, contrast(text, behind))
    }
  }
  return worst
}

const EVERY_HOUR = Array.from({ length: 69 }, (_, i) => (16 + i * 0.25) % 24)
const textOf = (selector: string) => colour(selector, 'color')!.rgb

test.each([
  ['a frost night’s word, in the lantern’s glow', ".sky-verdict[data-tone='frost']", [20.5], true],
  ['a careful night’s word', ".sky-verdict[data-tone='care']", [20.5], false],
  ['a quiet night’s word', ".sky-verdict[data-tone='safe']", [20.5], false],
  ['an unknown night’s word', ".sky-verdict[data-tone='unknown']", [20.5], false],
  ['tonight', '.sky-verdict__when', [20.5], true],
  ['the likely low', '.sky-verdict__low', [20.5], true],
  ['the morning question, at dawn', '.sky-verdict__question', [7.5], false],
  ['the wait for 4:30, at whatever hour it is', ".sky-verdict[data-tone='unknown']", EVERY_HOUR, false],
] as const)('%s reaches 7:1 on the cloth', (_what, selector, hours, lit) => {
  expect(worstOnCloth(textOf(selector), [...hours], lit)).toBeGreaterThanOrEqual(7)
})
