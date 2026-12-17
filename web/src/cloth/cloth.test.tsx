import { render } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Cloth } from './Cloth'
import { dotLattice } from './lattice'
import { skyBands, skyColour, skyRgb } from './sky'
import { stitchPath } from './stitch'

function hsl([r, g, b]: [number, number, number]) {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255]
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const light = (max + min) / 2
  const spread = max - min
  const sat = spread === 0 ? 0 : spread / (1 - Math.abs(2 * light - 1))
  let hue = 0
  if (spread !== 0) {
    if (max === rn) hue = ((gn - bn) / spread) % 6
    else if (max === gn) hue = (bn - rn) / spread + 2
    else hue = (rn - gn) / spread + 4
  }
  return { hue: (hue * 60 + 360) % 360, sat, light }
}

function reducedMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }))
}

afterEach(() => vi.unstubAllGlobals())

test('at 5:30 PM the horizon is red-ochre and the top of the cloth is already indigo', () => {
  const { top, low } = skyBands(17.5)
  const horizon = hsl(low)
  expect(horizon.hue).toBeGreaterThan(5)
  expect(horizon.hue).toBeLessThan(30)
  expect(horizon.sat).toBeGreaterThan(0.4)
  const zenith = hsl(top)
  expect(zenith.hue).toBeGreaterThan(215)
  expect(zenith.hue).toBeLessThan(260)
  expect(zenith.light).toBeLessThan(0.35)
})

test('at 3 AM the whole cloth is lamp-black', () => {
  const { top, mid, low } = skyBands(3)
  expect(skyColour(3)).toBe('#0a0e24')
  expect(mid).toEqual(skyRgb(3))
  for (const band of [top, low]) expect(hsl(band).light).toBeLessThan(0.14)
})

test('at 7 AM the horizon is saffron while the top is still blue', () => {
  const { top, low } = skyBands(7)
  expect(hsl(low).hue).toBeGreaterThan(8)
  expect(hsl(low).hue).toBeLessThan(40)
  expect(hsl(low).light).toBeGreaterThan(0.4)
  expect(top[2]).toBeGreaterThan(top[0] + 40)
})

test('the sky changes smoothly: no jump between neighbouring minutes', () => {
  for (let minute = 0; minute < 17 * 60; minute += 1) {
    const a = skyBands(16 + minute / 60)
    const b = skyBands(16 + (minute + 1) / 60)
    for (const band of ['top', 'mid', 'low'] as const) {
      const jump = Math.max(...a[band].map((channel, i) => Math.abs(channel - b[band][i])))
      expect(jump).toBeLessThan(6)
    }
  }
})

test('the lattice is the same every time for one seed', () => {
  expect(dotLattice(7, 24, 9)).toEqual(dotLattice(7, 24, 9))
})

test('a different seed ties different knots', () => {
  expect(dotLattice(7, 24, 9)).not.toEqual(dotLattice(8, 24, 9))
})

test('every knot sits on the cloth, close to its place on the grid', () => {
  const rows = 32
  const cols = 16
  const dots = dotLattice(3, rows, cols)
  for (const dot of dots) {
    expect(dot.x).toBeGreaterThanOrEqual(0)
    expect(dot.x).toBeLessThanOrEqual(1)
    expect(dot.y).toBeGreaterThanOrEqual(0)
    expect(dot.y).toBeLessThanOrEqual(1)
    const gridX = (dot.col + 0.25 + (dot.row % 2) * 0.5) / cols
    const gridY = (dot.row + 0.5) / rows
    expect(Math.abs(dot.x - gridX)).toBeLessThan(0.08 / cols)
    expect(Math.abs(dot.y - gridY)).toBeLessThan(0.12 / rows)
  }
})

test('the knots make a diamond trellis with one knot at the heart of each diamond', () => {
  const dots = dotLattice(11, 64, 32)
  const at = (kind: string) => dots.filter((dot) => dot.kind === kind)
  // Lattice coordinates: a runs along one diagonal, b along the other.
  const a = (dot: { row: number; col: number }) => (2 * dot.col + (dot.row % 2) + dot.row) / 2
  const b = (dot: { row: number; col: number }) => (2 * dot.col + (dot.row % 2) - dot.row) / 2
  const mod = (value: number) => ((value % 4) + 4) % 4
  for (const dot of at('trellis')) expect(mod(a(dot)) === 0 || mod(b(dot)) === 0).toBe(true)
  for (const dot of [...at('star'), ...at('heart')]) expect([mod(a(dot)), mod(b(dot))]).toEqual([2, 2])
  for (const dot of at('fill')) expect(mod(a(dot)) === 2 || mod(b(dot)) === 2).toBe(true)
  // 64 rows by 32 columns holds 128 diamonds: seven trellis knots, four fill and one heart each.
  expect(at('trellis').length).toBe(128 * 7)
  expect(at('fill').length).toBe(128 * 4)
  expect(at('star').length + at('heart').length).toBe(128)
  expect(at('star').length).toBeGreaterThan(128 * 0.4)
  expect(at('star').length).toBeLessThan(128 * 0.85)
})

test('a stitch starts and ends exactly on its first and last point', () => {
  const path = stitchPath([[0, 10], [50, 40], [100, 20], [150, 80]])
  expect(path.startsWith('M0 10')).toBe(true)
  expect(path.endsWith('150 80')).toBe(true)
  expect(path.match(/C/g)?.length).toBe(3)
})

test('a stitch is drawn the same way twice, and needs two points', () => {
  const points: [number, number][] = [[0, 0], [10, 5], [20, 0]]
  expect(stitchPath(points)).toBe(stitchPath(points))
  expect(stitchPath([[4, 4]])).toBe('')
})

test('with reduced motion the cloth shows the final night at once', () => {
  reducedMotion(true)
  const frame = vi.fn(() => 1)
  vi.stubGlobal('requestAnimationFrame', frame)
  const { container } = render(<Cloth intro hour={5.5} frost={1.2} label="night" />)
  const canvas = container.querySelector('canvas')!
  expect(canvas.dataset.hour).toBe('5.50')
  expect(canvas.dataset.frost).toBe('1.20')
  expect(frame).not.toHaveBeenCalled()
})

test('without reduced motion the intro begins at dusk and asks for frames', () => {
  reducedMotion(false)
  const frame = vi.fn(() => 1)
  vi.stubGlobal('requestAnimationFrame', frame)
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  const { container } = render(<Cloth intro hour={5.5} frost={1.2} label="night" />)
  const canvas = container.querySelector('canvas')!
  expect(canvas.dataset.hour).toBe('16.00')
  expect(canvas.dataset.frost).toBe('0.00')
  expect(frame).toHaveBeenCalled()
})

test('the cloth is described for people who cannot see it', () => {
  reducedMotion(true)
  const { getByRole } = render(<Cloth hour={3} frost={0} label="A quiet night" />)
  expect(getByRole('img', { name: 'A quiet night' })).toBeTruthy()
})
