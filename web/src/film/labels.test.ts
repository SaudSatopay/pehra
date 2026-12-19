import { expect, test } from 'vitest'
import { FIRST_NIGHT, loadReplay } from '../data/replays'
import type { Replay } from '../data/types'
import { Ink, placeReading, spots } from './labels'
import { frameFor, inkOf, nameLines, NIGHT_MINUTES, nightScale } from './scale'

const replay = loadReplay(FIRST_NIGHT) as Replay

test('a word is clear only where no line passes under it, steep lines included', () => {
  const flat = new Ink().line([[0, 50], [100, 50]], 2)
  expect(flat.clear({ x: 10, y: 30, w: 20, h: 10 }, 3)).toBe(true)
  expect(flat.clear({ x: 10, y: 45, w: 20, h: 10 }, 3)).toBe(false)
  // Between its two points a steep line covers every height: a box between them is crossed.
  const steep = new Ink().line([[0, 0], [10, 100]], 1)
  expect(steep.clear({ x: 4, y: 40, w: 2, h: 10 }, 0)).toBe(false)
  expect(steep.clear({ x: 20, y: 40, w: 2, h: 10 }, 0)).toBe(true)
  // A word keeps its distance from another word; a dot may be closer.
  const words = new Ink().rect({ x: 0, y: 0, w: 50, h: 12, gap: 14 })
  expect(words.clear({ x: 58, y: 0, w: 20, h: 12 }, 2)).toBe(false)
  expect(words.clear({ x: 70, y: 0, w: 20, h: 12 }, 2)).toBe(true)
})

test.each([[360, 740], [1280, 800], [1920, 1080]])(
  'at %i x %i both lines are named clear of every line, and at every minute both readings find room',
  (width, height) => {
    const wide = width >= 900
    const scale = nightScale(replay, frameFor(width, height))
    const { x, y, lines, box } = scale
    const ink = inkOf(scale)
    const names = nameLines(scale, ink, {
      forecast: 'Forecast',
      estimate: 'Pehra’s estimate',
      prefer: wide ? { forecast: 240, estimate: 240 } : { forecast: 600, estimate: 0 },
      estimateSide: wide ? 'below' : 'above',
      bounds: { x: 4, y: box.top - 16, w: box.right - 4, h: box.danger - 4 - (box.top - 16) },
    })
    expect(names.forecast).not.toBeNull()
    expect(names.estimate).not.toBeNull()
    // Clear of every line, their own included.
    expect(ink.clear(names.forecast!.rect, 2)).toBe(true)
    expect(ink.clear(names.estimate!.rect, 2)).toBe(true)

    // As in the film: a name steps aside while the cursor passes through it.
    const passing = (m: number, rect: { x: number; w: number }) => x(m) > rect.x - 8 && x(m) < rect.x + rect.w + 8
    const readingBounds = { x: 2, y: box.top - 24, w: box.width - 4, h: box.danger - 2 - (box.top - 24) }
    const missing: number[] = []
    for (let m = 30; m <= NIGHT_MINUTES - 30; m += 5) {
      const f = lines.forecast.valueAt(m)
      const e = lines.estimate.valueAt(m)
      if (f === null || e === null) continue
      const more = [names.forecast!, names.estimate!].map((n) => (passing(m, n.rect) ? null : n.rect))
      const fDot = { x: x(m) - 5, y: y(f) - 5, w: 10, h: 10, gap: 2 }
      const eDot = { x: x(m) - 6, y: y(e) - 6, w: 12, h: 12, gap: 2 }
      const fx = placeReading('10.0°', [x(m), y(f)], 13, 30, spots('above'), ink, readingBounds, [...more, fDot, eDot])
      const ex = placeReading('10.0°', [x(m), y(e)], 13, 30, spots('below'), ink, readingBounds,
        [...more, fDot, eDot, fx?.rect ?? null], ['high', 'low'])
      if (!fx || !ex) missing.push(m)
      if (fx) expect(ink.clear(fx.rect, 2)).toBe(true)
      if (ex) expect(ink.clear(ex.rect, 2, [], ['high', 'low'])).toBe(true)
    }
    expect(missing).toEqual([])
  },
)
