/* Where the knots are tied. Bandhani is planned on a grid and tied by hand, so every knot sits
   a little off its mark. The pattern is a jaal: a trellis of diamonds, one knot at the heart of
   each. The same seed always ties the same cloth. */

export type Dot = {
  x: number // 0 to 1 across the cloth
  y: number // 0 to 1 down the cloth
  row: number
  col: number
  size: number // around 1
  turn: number // radians; the knots are squarish and never quite straight
  order: number // 0 to 1; breaks up the moment each knot changes
  /* trellis: the lines of the diamonds. star: the heart of a diamond, tied to show at night.
     heart: a heart that stays plain. fill: the finer lines that only frost brings out. */
  kind: 'trellis' | 'star' | 'heart' | 'fill'
}

function mulberry32(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = state
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

const DIAMOND = 4 // knots along one side of a diamond
const STAR_SHARE = 0.62

const wrap = (value: number) => ((value % DIAMOND) + DIAMOND) % DIAMOND

export function dotLattice(seed: number, rows: number, cols: number): Dot[] {
  const random = mulberry32(seed)
  const dots: Dot[] = []
  for (let row = 0; row < rows; row += 1) {
    const shift = row % 2
    for (let col = 0; col < cols; col += 1) {
      const [dx, dy, size, turn, order, pick] = [random(), random(), random(), random(), random(), random()]
      // The two diagonals of the cloth, counted in knots.
      const a = wrap((2 * col + shift + row) / 2)
      const b = wrap((2 * col + shift - row) / 2)
      const half = DIAMOND / 2
      let kind: Dot['kind']
      if (a === 0 || b === 0) kind = 'trellis'
      else if (a === half && b === half) kind = pick < STAR_SHARE ? 'star' : 'heart'
      else if (a === half || b === half) kind = 'fill'
      else continue
      dots.push({
        x: (col + 0.25 + shift * 0.5 + (dx - 0.5) * 0.12) / cols,
        y: (row + 0.5 + (dy - 0.5) * 0.2) / rows,
        row,
        col,
        size: 0.88 + size * 0.24,
        turn: (turn - 0.5) * 0.6,
        order,
        kind,
      })
    }
  }
  return dots
}
