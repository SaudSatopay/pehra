/* Where the knots are tied. Bandhani is planned on a grid and tied by hand, so every knot
   sits a little off its mark. The same seed always ties the same cloth. */

export type Dot = {
  x: number // 0 to 1 across the cloth
  y: number // 0 to 1 down the cloth
  row: number
  col: number
  size: number // around 1
  turn: number // radians; the knots are squarish and never quite straight
  order: number // 0 to 1; breaks up the moment each knot appears
  kind: 'star' | 'trellis' | 'fill'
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

const DIAMOND = 8 // half-steps between the lines of the trellis
const STAR_SHARE = 0.07

export function dotLattice(seed: number, rows: number, cols: number): Dot[] {
  const random = mulberry32(seed)
  const dots: Dot[] = []
  for (let row = 0; row < rows; row += 1) {
    const shift = row % 2
    for (let col = 0; col < cols; col += 1) {
      const x = (col + 0.25 + shift * 0.5 + (random() - 0.5) * 0.16) / cols
      const y = (row + 0.5 + (random() - 0.5) * 0.18) / rows
      const step = 2 * col + shift
      const onTrellis = (step + row) % DIAMOND === 0 || (((step - row) % DIAMOND) + DIAMOND) % DIAMOND === 0
      const star = random() < STAR_SHARE
      dots.push({
        x,
        y,
        row,
        col,
        size: 0.82 + random() * 0.36,
        turn: (random() - 0.5) * 0.7,
        order: random(),
        kind: star ? 'star' : onTrellis ? 'trellis' : 'fill',
      })
    }
  }
  return dots
}
