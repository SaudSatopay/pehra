import { render } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Cloth } from './Cloth'
import { dotLattice } from './lattice'
import { skyColour, skyRgb } from './sky'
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

test('at 5:30 PM the cloth is in the red-ochre family', () => {
  const { hue, sat } = hsl(skyRgb(17.5))
  expect(hue).toBeGreaterThan(5)
  expect(hue).toBeLessThan(30)
  expect(sat).toBeGreaterThan(0.4)
})

test('at 3 AM the cloth is lamp-black', () => {
  expect(skyColour(3)).toBe('#0a0e24')
})

test('at 7 AM the cloth is ash-blue', () => {
  const [r, , b] = skyRgb(7)
  const { sat, light } = hsl(skyRgb(7))
  expect(b).toBeGreaterThan(r)
  expect(sat).toBeLessThan(0.35)
  expect(light).toBeGreaterThan(0.3)
  expect(light).toBeLessThan(0.65)
})

test('the sky changes smoothly: no jump between neighbouring minutes', () => {
  for (let minute = 0; minute < 17 * 60; minute += 1) {
    const a = skyRgb(16 + minute / 60)
    const b = skyRgb(16 + (minute + 1) / 60)
    const jump = Math.max(...a.map((channel, i) => Math.abs(channel - b[i])))
    expect(jump).toBeLessThan(6)
  }
})

test('the lattice is the same every time for one seed', () => {
  expect(dotLattice(7, 12, 9)).toEqual(dotLattice(7, 12, 9))
})

test('a different seed ties different knots', () => {
  expect(dotLattice(7, 12, 9)).not.toEqual(dotLattice(8, 12, 9))
})

test('every knot sits on the cloth, in offset rows', () => {
  const dots = dotLattice(3, 10, 8)
  expect(dots.length).toBe(80)
  for (const dot of dots) {
    expect(dot.x).toBeGreaterThanOrEqual(0)
    expect(dot.x).toBeLessThanOrEqual(1)
    expect(dot.y).toBeGreaterThanOrEqual(0)
    expect(dot.y).toBeLessThanOrEqual(1)
  }
  const rowZero = dots.filter((dot) => dot.row === 0).map((dot) => dot.x)
  const rowOne = dots.filter((dot) => dot.row === 1).map((dot) => dot.x)
  expect(Math.abs(rowOne[0] - rowZero[0])).toBeGreaterThan(0.02)
})

test('some knots are stars, most are not, and a trellis runs through the rest', () => {
  const dots = dotLattice(11, 30, 24)
  const stars = dots.filter((dot) => dot.kind === 'star').length
  const trellis = dots.filter((dot) => dot.kind === 'trellis').length
  expect(stars).toBeGreaterThan(dots.length * 0.03)
  expect(stars).toBeLessThan(dots.length * 0.15)
  expect(trellis).toBeGreaterThan(dots.length * 0.15)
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
