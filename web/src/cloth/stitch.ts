/* A line of running stitch through a set of points: a smooth curve that passes through every
   point. The stitch look comes from the dash pattern it is drawn with. */

export type Point = [number, number]

function n(value: number): string {
  return String(Math.round(value * 100) / 100)
}

export function stitchPath(points: Point[]): string {
  if (points.length < 2) return ''
  let path = `M${n(points[0][0])} ${n(points[0][1])}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const before = points[i - 1] ?? points[i]
    const from = points[i]
    const to = points[i + 1]
    const after = points[i + 2] ?? to
    const c1: Point = [from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6]
    const c2: Point = [to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6]
    path += `C${n(c1[0])} ${n(c1[1])} ${n(c2[0])} ${n(c2[1])} ${n(to[0])} ${n(to[1])}`
  }
  return path
}

/** Uneven on purpose: no two hand stitches are the same length. */
export const STITCH_DASH = '8 5 6.5 5.5 9 5 7 6'
