/* Frost, grown the way hoar frost grows on a leaf: a needle out from the edge, side needles at
   sixty degrees (ice is hexagonal), and smaller needles off those. Every needle knows when it
   starts and stops growing, so the frost can be drawn at any moment of the night, forwards or
   backwards, by one number from 0 (none) to 1 (the whole field white at dawn). */

import { random } from './field'
import type { Seed } from './field'

const STRIDE = 7 // x0, y0, x1, y1, start, end, level

export type Frost = { needles: Float32Array; count: number; sparkles: Float32Array }

const SIXTY = Math.PI / 3

export function growFrost(seeds: Seed[], seed: number): Frost {
  const rand = random(seed)
  const out: number[] = []
  const sparkles: number[] = []
  const add = (x0: number, y0: number, x1: number, y1: number, t0: number, t1: number, level: number) =>
    out.push(x0, y0, x1, y1, t0, t1, level)

  for (const s of seeds) {
    const reach = s.reach
    const speed = reach / 0.3 // the main needle grows in a third of the frost's time
    const when = (distance: number) => s.delay + distance / speed
    let angle = Math.atan2(s.dy, s.dx)
    let x = s.x
    let y = s.y
    const step = Math.max(2.2, reach / 5)
    let walked = 0
    let side = rand() < 0.5 ? 1 : -1
    while (walked < reach - 0.5) {
      const len = Math.min(step, reach - walked)
      angle += (rand() - 0.5) * 0.12
      const nx = x + Math.cos(angle) * len
      const ny = y + Math.sin(angle) * len
      add(x, y, nx, ny, when(walked), when(walked + len), 0)
      walked += len
      // Side needles at the joint, at sixty degrees, shorter towards the tip.
      const left = reach - walked
      if (left > 1.5 && walked > 1.5) {
        for (const turn of rand() < 0.7 ? [side, -side] : [side]) {
          const bl = left * (0.45 + rand() * 0.35)
          const ba = angle + turn * (SIXTY + (rand() - 0.5) * 0.12)
          const bx = nx + Math.cos(ba) * bl
          const by = ny + Math.sin(ba) * bl
          const b0 = when(walked)
          add(nx, ny, bx, by, b0, b0 + bl / speed, 1)
          if (bl > 4.5) {
            // A finer needle from the middle of the side needle, sixty degrees on again.
            const mx = nx + Math.cos(ba) * bl * 0.45
            const my = ny + Math.sin(ba) * bl * 0.45
            const sl = bl * (0.35 + rand() * 0.2)
            const sa = ba - turn * SIXTY
            const s0 = b0 + (bl * 0.45) / speed
            add(mx, my, mx + Math.cos(sa) * sl, my + Math.sin(sa) * sl, s0, s0 + sl / speed, 2)
          }
        }
        side = -side
      }
      x = nx
      y = ny
    }
    if (rand() < 0.07) sparkles.push(x, y, when(reach), (1.6 + rand() * 1.8) * Math.min(1, 0.5 + reach / 12))
  }
  return { needles: Float32Array.from(out), count: out.length / STRIDE, sparkles: Float32Array.from(sparkles) }
}

const WIDTH = [0.85, 0.55, 0.42]
const ALPHA = [0.95, 0.75, 0.55]

/** Draws the frost as it stands at `grown` (0 to 1) onto a canvas already scaled to CSS pixels. */
export function drawFrost(
  ctx: CanvasRenderingContext2D, frost: Frost, grown: number, width: number, height: number, clear = true,
) {
  if (clear) ctx.clearRect(0, 0, width, height)
  if (grown <= 0) return
  const n = frost.needles
  ctx.lineCap = 'round'
  // A soft halo under the main needles: frost catches what light there is.
  ctx.strokeStyle = 'rgba(228, 238, 246, 0.07)'
  ctx.lineWidth = 2.4
  ctx.beginPath()
  for (let i = 0; i < n.length; i += STRIDE) {
    if (n[i + 6] !== 0 || n[i + 4] >= grown) continue
    const share = Math.min(1, (grown - n[i + 4]) / (n[i + 5] - n[i + 4]))
    ctx.moveTo(n[i], n[i + 1])
    ctx.lineTo(n[i] + (n[i + 2] - n[i]) * share, n[i + 1] + (n[i + 3] - n[i + 1]) * share)
  }
  ctx.stroke()
  for (let level = 0; level < 3; level++) {
    ctx.strokeStyle = `rgba(228, 238, 246, ${ALPHA[level]})`
    ctx.lineWidth = WIDTH[level]
    ctx.beginPath()
    for (let i = 0; i < n.length; i += STRIDE) {
      if (n[i + 6] !== level || n[i + 4] >= grown) continue
      const share = Math.min(1, (grown - n[i + 4]) / (n[i + 5] - n[i + 4]))
      ctx.moveTo(n[i], n[i + 1])
      ctx.lineTo(n[i] + (n[i + 2] - n[i]) * share, n[i + 1] + (n[i + 3] - n[i + 1]) * share)
    }
    ctx.stroke()
  }
  // A few tips catch the light once they are fully grown: a bright point with a faint glint.
  const s = frost.sparkles
  ctx.strokeStyle = 'rgba(244, 249, 252, 0.5)'
  ctx.lineWidth = 0.5
  ctx.beginPath()
  for (let i = 0; i < s.length; i += 4) {
    if (s[i + 2] > grown) continue
    const r = s[i + 3] * Math.min(1, (grown - s[i + 2]) * 8)
    ctx.moveTo(s[i] - r, s[i + 1])
    ctx.lineTo(s[i] + r, s[i + 1])
    ctx.moveTo(s[i], s[i + 1] - r * 0.6)
    ctx.lineTo(s[i], s[i + 1] + r * 0.6)
  }
  ctx.stroke()
  ctx.fillStyle = 'rgba(248, 251, 253, 0.95)'
  ctx.beginPath()
  for (let i = 0; i < s.length; i += 4) {
    if (s[i + 2] > grown) continue
    ctx.moveTo(s[i] + 0.8, s[i + 1])
    ctx.arc(s[i], s[i + 1], 0.8, 0, Math.PI * 2)
  }
  ctx.fill()
}

/** How much frost stands on the field when the estimate reads `estimate`: none two degrees
    above danger, all of it a degree below. */
export function frostFor(estimate: number | null, threshold: number): number {
  if (estimate === null) return 0
  const s = Math.min(1, Math.max(0, (threshold + 2 - estimate) / 3))
  return s * s * (3 - 2 * s)
}
