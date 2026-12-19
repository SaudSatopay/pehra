/* Where the night picture's words go. A word is set only where it touches no line, no band edge
   and no other mark: the places it may go are tried in order of preference and the first one
   clear of everything is taken. Lines are drawn left to right, so each is kept as its points in
   that order and a word is tested against the stretch of line under it, nothing else. */

export type Rect = { x: number; y: number; w: number; h: number }
/** A mark to keep clear of; `gap` overrides how far (a dot can be closer than a word). */
export type Mark = Rect & { gap?: number }
export type Anchor = 'start' | 'middle' | 'end'
export type Point = [x: number, y: number]

/** A word set on the picture: where its text goes, and the room it takes. */
export type Placed = { x: number; y: number; anchor: Anchor; rect: Rect }

type Curve = { xs: number[]; top: number[]; bottom: number[]; name?: string }

/** Everything already drawn on the picture that a word must keep clear of. */
export class Ink {
  private curves: Curve[] = []
  private rects: Mark[] = []

  /** A line through points that run left to right, drawn `width` thick. A named line can be
      left out of a test: a label is placed against its own line separately. */
  line(points: Point[], width = 2, name?: string): this {
    if (points.length > 1) {
      this.curves.push({
        xs: points.map(([x]) => x),
        top: points.map(([, y]) => y - width / 2),
        bottom: points.map(([, y]) => y + width / 2),
        name,
      })
    }
    return this
  }

  /** A mark, or room kept for something laid over the picture. */
  rect(rect: Mark | null | undefined): this {
    if (rect && rect.w > 0 && rect.h > 0) this.rects.push(rect)
    return this
  }

  /** True when `rect` keeps `pad` from every line and `gap` from every mark, here and in
      `more` (the lines named in `except` aside). */
  clear(rect: Rect, pad = 3, more: (Mark | null)[] = [], except: string[] = [], gap = pad): boolean {
    const touches = (r: Mark | null) => {
      if (r === null) return false
      const g = r.gap ?? gap
      return r.x < rect.x + rect.w + g && r.x + r.w > rect.x - g && r.y < rect.y + rect.h + g && r.y + r.h > rect.y - g
    }
    if (this.rects.some(touches) || more.some(touches)) return false
    const x0 = rect.x - pad
    const x1 = rect.x + rect.w + pad
    const y0 = rect.y - pad
    const y1 = rect.y + rect.h + pad
    return !this.curves.some((curve) => !except.includes(curve.name ?? '') && crosses(curve, x0, x1, y0, y1))
  }
}

/** Whether a curve passes through the box from x0 to x1 and y0 to y1. Between two of its
    points the curve is straight, so over that stretch it covers every height between them. */
function crosses({ xs, top, bottom }: Curve, x0: number, x1: number, y0: number, y1: number): boolean {
  const n = xs.length
  if (x1 < xs[0] || x0 > xs[n - 1]) return false
  const at = (x: number): [number, number] => {
    let lo = 0
    let hi = n - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (xs[mid] <= x) lo = mid
      else hi = mid
    }
    const span = xs[hi] - xs[lo]
    const s = span > 0 ? Math.min(1, Math.max(0, (x - xs[lo]) / span)) : 0
    return [top[lo] + (top[hi] - top[lo]) * s, bottom[lo] + (bottom[hi] - bottom[lo]) * s]
  }
  const from = Math.max(x0, xs[0])
  const to = Math.min(x1, xs[n - 1])
  let [lastTop, lastBottom] = at(from)
  if (lastTop < y1 && lastBottom > y0) return true
  for (let i = 0; i < n; i++) {
    if (xs[i] <= from) continue
    if (xs[i] >= to) break
    const t = top[i]
    const b = bottom[i]
    if (Math.min(t, lastTop) < y1 && Math.max(b, lastBottom) > y0) return true
    lastTop = t
    lastBottom = b
  }
  const [t, b] = at(to)
  return Math.min(t, lastTop) < y1 && Math.max(b, lastBottom) > y0
}

/** Points along a line of the night, one every `step` minutes, placed on the picture. */
export function sample(valueAt: (m: number) => number | null, x: (m: number) => number, y: (v: number) => number,
  from: number, to: number, step = 5): Point[] {
  const points: Point[] = []
  for (let m = from; m <= to + 1e-6; m += step) {
    const v = valueAt(Math.min(m, to))
    if (v !== null) points.push([x(Math.min(m, to)), y(v)])
  }
  return points
}

const DEVANAGARI = /[\u0900-\u097f]/

let measurer: CanvasRenderingContext2D | null | undefined
const FAMILY = "'Anek Latin Variable', 'Anek Devanagari Variable', 'Noto Sans Devanagari', sans-serif"

/** How wide a line of the chart's text is, in CSS pixels. */
export function textWidth(text: string, size: number, weight = 500, family = FAMILY): number {
  if (measurer === undefined) {
    try {
      measurer = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
    } catch {
      measurer = null
    }
  }
  if (measurer) {
    measurer.font = `${weight} ${size}px ${family}`
    const width = measurer.measureText(text).width
    if (width > 0) return width
  }
  // No canvas (tests, or a browser that refuses): a fair guess from the letters.
  const marks = text.match(/[\u0900-\u0902\u093a-\u094f\u0951-\u0957\u0962\u0963]/g)?.length ?? 0
  return (text.length - marks) * size * (DEVANAGARI.test(text) ? 0.56 : 0.54)
}

/** The room a line of text takes when set at x on `baseline`. Devanagari stands taller than
    Latin (its marks rise above the headline and hang below the letters). */
export function textRect(text: string, x: number, baseline: number, anchor: Anchor, size: number, width: number): Rect {
  const tall = DEVANAGARI.test(text)
  const rise = size * (tall ? 0.98 : 0.76)
  const fall = size * (tall ? 0.34 : 0.24)
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2
  return { x: left, y: baseline - rise, w: width, h: rise + fall }
}

export type LineLabel = {
  text: string
  size: number
  weight: number
  /** The top and bottom of what the label names (a line, or a line with its band), at a minute. */
  upper: (m: number) => number | null
  lower: (m: number) => number | null
  /** Above or below what it names, by preference. */
  side: 'above' | 'below'
  /** The minute it would rather sit at. */
  prefer: number
  /** The lines that make up what it names, kept clear by `upper` and `lower` themselves. */
  own: string[]
}

/** Names a line where it can be read: next to the line it names, clear of every other mark,
    as close to its preferred minute and as near its line as the picture allows. */
export function placeLineLabel(label: LineLabel, ink: Ink, x: (m: number) => number, bounds: Rect,
  minutes: [from: number, to: number], more: (Mark | null)[] = []): Placed | null {
  const width = textWidth(label.text, label.size, label.weight)
  const probe = textRect(label.text, 0, 0, 'middle', label.size, width)
  const perPixel = (minutes[1] - minutes[0]) / Math.max(1, x(minutes[1]) - x(minutes[0]))
  const found: { best: { placed: Placed; score: number } | null } = { best: null }

  /** Tries the label over the minutes from `m0` to `m1`, set at `at` with `anchor`. */
  function consider(m: number, m0: number, m1: number, at: number, anchor: Anchor) {
    // The highest and lowest the named thing reaches under the label's width.
    let high = Infinity
    let low = -Infinity
    const span = Math.max(1, Math.ceil(width / 4))
    for (let k = 0; k <= span; k++) {
      const u = label.upper(m0 + ((m1 - m0) * k) / span)
      const l = label.lower(m0 + ((m1 - m0) * k) / span)
      if (u !== null) high = Math.min(high, u)
      if (l !== null) low = Math.max(low, l)
    }
    if (!Number.isFinite(high) || !Number.isFinite(low)) return
    for (const side of ['above', 'below'] as const) {
      for (const gap of [6, 9, 13, 18]) {
        const baseline = side === 'above' ? high - gap - (probe.y + probe.h) : low + gap - probe.y
        const rect = textRect(label.text, at, baseline, anchor, label.size, width)
        if (rect.x < bounds.x || rect.x + rect.w > bounds.x + bounds.w) break
        if (rect.y < bounds.y || rect.y + rect.h > bounds.y + bounds.h) continue
        if (!ink.clear(rect, 2, more, [], 6)) continue
        // A label that crowds another line or word reads as naming that one: keep room round it.
        const crowded = ink.clear(rect, 12, more, label.own) ? 0 : 1.4
        const score = Math.abs(m - label.prefer) / 90 + (gap - 6) / 5 + (side === label.side ? 0 : 1.6) + crowded
        if (!found.best || score < found.best.score) found.best = { placed: { x: at, y: baseline, anchor, rect }, score }
        break
      }
    }
  }

  // Along the line, centred on a minute; then at its head, where a line is often named best.
  for (let m = minutes[0]; m <= minutes[1]; m += 10) consider(m, m - (width / 2) * perPixel, m + (width / 2) * perPixel, x(m), 'middle')
  consider(minutes[0], minutes[0], minutes[0] + width * perPixel, x(minutes[0]), 'start')
  return found.best?.placed ?? null
}

/** The places a reading may take beside its dot, in order of preference: beside the cursor on
    the side with room, above or below the dot, then a little further out. */
export type Spot = { side: 1 | -1; dy: number }

export function spots(prefer: 'above' | 'below'): Spot[] {
  const above = [-7, -14, -22, -32]
  const below = [17, 24, 32, 42]
  const order = prefer === 'above' ? [above, below] : [below, above]
  const out: Spot[] = []
  for (const list of order) {
    for (const dy of list) {
      out.push({ side: 1, dy })
      out.push({ side: -1, dy })
    }
  }
  return out
}

/** Sets a reading beside its dot, at the first clear spot; failing that, at the first spot
    clear of everything but the lines in `own` (a reading may sit inside its own range). Null
    when no spot is clear: the reading steps aside. */
export function placeReading(text: string, dot: Point, size: number, width: number, options: Spot[],
  ink: Ink, bounds: Rect, more: (Mark | null)[], own: string[] = []): Placed | null {
  for (const except of own.length ? [[], own] : [[]]) {
    for (const { side, dy } of options) {
      const x = dot[0] + side * 9
      const anchor: Anchor = side === 1 ? 'start' : 'end'
      const rect = textRect(text, x, dot[1] + dy, anchor, size, width)
      if (rect.x < bounds.x || rect.x + rect.w > bounds.x + bounds.w) continue
      if (rect.y < bounds.y || rect.y + rect.h > bounds.y + bounds.h) continue
      if (ink.clear(rect, 2, more, except, 6)) return { x, y: dot[1] + dy, anchor, rect }
    }
  }
  return null
}
