/* The field at the foot of the film: a nursery row of winter vegetable seedlings, standing in
   the soil below the danger line. Drawn once for each size of the stage, from a fixed seed, so
   the same night always shows the same row. Also says where on the leaves frost can form: on
   the edges that face the open sky, where a leaf loses its heat fastest. */

import type { Box } from './scale'

export type Point = [number, number]
export type Seed = { x: number; y: number; dx: number; dy: number; reach: number; delay: number }

export type FieldLeaf = { d: string; rib: string }

export type Field = {
  leaves: FieldLeaf[] // each leaf in drawing order, so the nearer ones cover the ones behind
  stems: string // stems and stalks
  seeds: Seed[]
}

export function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Leaf = { outline: Point[]; rib: Point[] }

const f = (v: number) => Math.round(v * 10) / 10
const poly = (points: Point[], close = true) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)},${f(y)}`).join('') + (close ? 'Z' : '')

/** One ovate leaf: broadest a third of the way out, its tip bending under its own weight. */
function leaf(base: Point, angle: number, length: number, width: number, droop: number): Leaf {
  const dir: Point = [Math.sin(angle), -Math.cos(angle)]
  const normal: Point = [-dir[1], dir[0]]
  const axis = (u: number): Point => [
    base[0] + dir[0] * length * u,
    base[1] + dir[1] * length * u + droop * length * u * u,
  ]
  const half = (u: number) => width * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.85) * (1 - 0.18 * u)
  const steps = 14
  const left: Point[] = []
  const right: Point[] = []
  const rib: Point[] = []
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const [ax, ay] = axis(u)
    const w = half(u)
    left.push([ax + normal[0] * w, ay + normal[1] * w])
    right.push([ax - normal[0] * w, ay - normal[1] * w])
    rib.push([ax, ay])
  }
  return { outline: [...left, ...right.reverse()], rib }
}

function inside([x, y]: Point, shape: Point[]): boolean {
  let hit = false
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [xi, yi] = shape[i]
    const [xj, yj] = shape[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

type Plant = { leaves: Leaf[]; stems: Point[][] }

/** One young vegetable plant: a slender stem with narrow leaves set alternately up it, the lower
    ones longer and bending under their weight, two small ones at the tip. */
function plant(rand: () => number, x: number, soil: number, height: number): Plant {
  const lean = (rand() - 0.5) * 0.18
  const stemAt = (u: number): Point => [x + Math.sin(lean) * height * u + Math.sin(u * 3 + x) * 1.2, soil - height * u]
  const stem: Point[] = Array.from({ length: 9 }, (_, i) => stemAt(i / 8))
  const stems: Point[][] = [stem]
  const leaves: Leaf[] = []
  const nodes = 4 + Math.floor(rand() * 3)
  let side = rand() < 0.5 ? 1 : -1
  for (let k = 0; k < nodes; k++) {
    const u = 0.16 + (k / nodes) * 0.72 + (rand() - 0.5) * 0.06
    const node = stemAt(u)
    const angle = side * (0.55 + (1 - u) * 0.7 + (rand() - 0.5) * 0.25) + lean
    const length = height * (0.28 + 0.42 * (1 - u)) * (0.9 + rand() * 0.25)
    const stalk = length * 0.2
    const base: Point = [node[0] + Math.sin(angle) * stalk, node[1] - Math.cos(angle) * stalk + stalk * 0.2]
    stems.push([node, base])
    leaves.push(leaf(base, angle, length, length * (0.15 + rand() * 0.05), 0.12 + (1 - u) * 0.35))
    side = -side
  }
  const tip = stemAt(1)
  for (const turn of [-1, 1]) {
    leaves.push(leaf(tip, lean + turn * (0.3 + rand() * 0.2), height * (0.17 + rand() * 0.07), height * 0.035, 0.05))
  }
  return { leaves, stems }
}

/** The nursery row for a stage of this size. `dense` is false on a phone: fewer crystals. */
export function growField(box: Box, seed: number, dense: boolean): Field {
  const rand = random(seed)
  const room = box.soil - box.danger
  const spacing = dense ? 84 : 58
  const tallest = Math.min(room * 0.58, dense ? 96 : 74)
  const row: Plant[] = []
  for (let x = rand() * spacing * 0.5; x < box.width + spacing * 0.5; x += spacing * (0.82 + rand() * 0.36)) {
    row.push(plant(rand, x, box.soil, tallest * (0.7 + rand() * 0.3)))
  }

  const leaves = row.flatMap((p) => p.leaves.map((l) => ({ d: poly(l.outline), rib: poly(l.rib.slice(1, 12), false) })))
  const stems = row.flatMap((p) => p.stems.map((s) => poly(s, false))).join('')

  // Where crystals start: along the edges that face up, unless another leaf covers the spot.
  // Crystals keep to the plant's size: on a small row they are short and set further apart, so
  // the rime stays crisp at the edges instead of furring the whole plant.
  const seeds: Seed[] = []
  const size = Math.min(1, Math.max(0.5, tallest / (dense ? 96 : 74)))
  const reach = (dense ? 1 : 0.8) * size
  const gapAlong = (dense ? 4.6 : 4.4) * (1.5 - 0.5 * size)
  for (let pi = 0; pi < row.length; pi++) {
    const own = row[pi].leaves
    const next = row[pi + 1]?.leaves ?? [] // drawn after this plant, so in front of it
    for (const l of own) {
      const outline = l.outline
      const order = own.indexOf(l)
      const above = own.slice(order + 1)
      let walked = gapAlong * rand()
      for (let i = 1; i < outline.length; i++) {
        const [x0, y0] = outline[i - 1]
        const [x1, y1] = outline[i]
        const len = Math.hypot(x1 - x0, y1 - y0)
        if (len === 0) continue
        let along = gapAlong - walked
        walked += len
        while (along <= len) {
          const mx = x0 + ((x1 - x0) * along) / len
          const my = y0 + ((y1 - y0) * along) / len
          along += gapAlong
          let nx = (y1 - y0) / len
          let ny = -(x1 - x0) / len
          // Point the normal away from the leaf's middle.
          const [cx, cy] = l.rib[7]
          if ((mx - cx) * nx + (my - cy) * ny < 0) {
            nx = -nx
            ny = -ny
          }
          if (ny > 0.35) continue // faces the ground
          const probe: Point = [mx + nx * 1.2, my + ny * 1.2]
          if (above.some((o) => inside(probe, o.outline)) || next.some((o) => inside(probe, o.outline))) continue
          const turn = (rand() - 0.5) * 0.8
          const ux = nx * 0.7
          const uy = ny * 0.7 - 0.3
          const dx = ux * Math.cos(turn) - uy * Math.sin(turn)
          const dy = ux * Math.sin(turn) + uy * Math.cos(turn)
          const n = Math.hypot(dx, dy)
          const up = Math.max(0, -ny)
          seeds.push({
            x: mx, y: my, dx: dx / n, dy: dy / n,
            reach: (3 + rand() * 5 + up * 4) * reach,
            delay: 0.02 + rand() * 0.5 + (1 - up) * 0.12,
          })
        }
        walked %= gapAlong
      }
    }
  }
  // Hoar frost on the bare ground between the plants.
  for (let x = rand() * 4; x < box.width; x += ((dense ? 3.4 : 4) + rand() * 3) * (2 - size)) {
    const a = (rand() - 0.5) * 1.1
    seeds.push({
      x, y: box.soil + 0.5, dx: Math.sin(a), dy: -Math.cos(a),
      reach: (2 + rand() * 4.5) * reach, delay: 0.15 + rand() * 0.6,
    })
  }

  return { leaves, stems, seeds }
}
