/* Paints the night as a length of tie-dyed cloth.
   Sky: an indigo ground whose horizon takes the colour of the hour. Knots: a trellis of resist
   dots, faint until the cold reaches them, then white. Stars: the knot at the heart of each
   diamond, dyed yellow. Field: the border band at the foot of the cloth, with the crop tied
   into it three knots to a seedling. */

import type { Dot } from './lattice'
import { css, darkness, groundAt, mix, skyBands, smoothstep } from './sky'
import type { RGB } from './sky'

export type ClothLook = {
  hour: number // clock hour
  frost: number // how far down the sky the cold has come: 0 top, 1 at the field's edge
  fieldFrost: number // share of the field's knots that have turned white, 0 to 1
  lit: boolean // the lantern is burning
  skyTop: number // where the warmest temperature sits, as a share of the height
  fieldTop: number // where the field band begins
  lanternX: number // where the lantern stands, as a share of the width
}

export type ClothAssets = { dots: Dot[]; rows: number; cols: number; grain: HTMLCanvasElement | null }

const KHADIYA: RGB = [246, 241, 228]
const KAJAL: RGB = [10, 14, 36]
const GERU_DEEP: RGB = [126, 53, 25]
const GERU: RGB = [181, 83, 46]
const KESAR: RGB = [242, 162, 12]
const STAR: RGB = [240, 214, 112] // a knot dipped in turmeric before the indigo
const LEAF: RGB = [176, 208, 128]

export const BORDER = 26 // the tied border along the top edge, in px

/** One resist knot: a squarish pale patch, a halo where the dye crept in, a dyed pinch at its heart. */
function knot(
  ctx: CanvasRenderingContext2D, x: number, y: number, side: number, turn: number,
  pale: string, heart: string | null, alpha: number,
) {
  if (alpha <= 0.01 || side <= 0.3) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  ctx.fillStyle = pale
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.roundRect(-side / 2, -side / 2, side, side, side * 0.3)
  ctx.fill()
  if (heart && side > 3) {
    ctx.fillStyle = heart
    ctx.globalAlpha = Math.min(1, alpha * 1.1)
    ctx.beginPath()
    ctx.roundRect(-side * 0.17, -side * 0.15, side * 0.34, side * 0.34, side * 0.1)
    ctx.fill()
  }
  ctx.restore()
}

/** A block-printed buti: eight petals round a seed, as a carved wooden block leaves it on cloth.
    The seed is a second, separate print, so it sits a hair off the flower. */
function buti(
  ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number,
  ink: string, seed: string | null, alpha: number,
) {
  if (alpha <= 0.01 || r <= 0.6) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  ctx.globalAlpha = alpha
  ctx.fillStyle = ink
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4
    ctx.beginPath()
    ctx.ellipse(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.44, r * (i % 2 ? 0.17 : 0.22), a, 0, Math.PI * 2)
    ctx.fill()
  }
  if (seed) {
    ctx.fillStyle = seed
    ctx.beginPath()
    ctx.arc(r * 0.06, -r * 0.05, r * 0.2, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** An eight-pointed tara, the star of an ajrakh block. */
function tara(
  ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number,
  ink: string, seed: string | null, alpha: number,
) {
  if (alpha <= 0.01 || r <= 0.6) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  ctx.globalAlpha = alpha
  ctx.fillStyle = ink
  ctx.beginPath()
  for (let i = 0; i < 16; i += 1) {
    const a = (i * Math.PI) / 8
    const reach = i % 2 ? r * 0.42 : r
    ctx.lineTo(Math.cos(a) * reach, Math.sin(a) * reach)
  }
  ctx.closePath()
  ctx.fill()
  if (seed) {
    ctx.fillStyle = seed
    ctx.beginPath()
    ctx.arc(-r * 0.05, r * 0.06, r * 0.22, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** One dana: the smallest dot of the printed trellis. */
function dana(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, ink: string, alpha: number) {
  if (alpha <= 0.01 || r <= 0.3) return
  ctx.globalAlpha = alpha
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
}

/** A steady pseudo-random number for the thing at (i, j). */
function scatter(i: number, j: number): number {
  const value = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453
  return value - Math.floor(value)
}

export function paintCloth(
  ctx: CanvasRenderingContext2D, width: number, height: number, look: ClothLook, assets: ClothAssets,
) {
  const bands = skyBands(look.hour)
  const dark = darkness(look.hour)
  const fieldY = look.fieldTop * height
  const skyTopY = look.skyTop * height
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  // The dyed ground, dipped band by band: each dip leaves a hard, wavering tide-mark where the
  // indigo stopped climbing the cloth, so the sky changes in steps, never in a smooth wash.
  const dips = 9
  for (let k = 0; k < dips; k += 1) {
    const top = (k / dips) * fieldY
    const colour = groundAt(bands, (k + 0.5) / dips)
    const edge = (x: number) =>
      k === 0 ? 0 : top + Math.sin(x * 0.017 + k * 1.7) * 3.2 + Math.sin(x * 0.053 + k * 0.9) * 1.4
    ctx.beginPath()
    ctx.moveTo(0, edge(0))
    for (let x = 12; x < width + 12; x += 12) ctx.lineTo(x, edge(x))
    ctx.lineTo(width, fieldY)
    ctx.lineTo(0, fieldY)
    ctx.closePath()
    ctx.fillStyle = css(colour)
    ctx.fill()
    if (k > 0) {
      ctx.beginPath()
      ctx.moveTo(0, edge(0))
      for (let x = 12; x < width + 12; x += 12) ctx.lineTo(x, edge(x))
      ctx.strokeStyle = css(mix(colour, KAJAL, 0.35), 0.55)
      ctx.lineWidth = 1.3
      ctx.stroke()
    }
  }

  // The field: the border band of the veil, in red earth.
  const earth = mix(mix(GERU_DEEP, KAJAL, 0.58 * dark), bands.low, 0.1)
  const soil = ctx.createLinearGradient(0, fieldY, 0, height)
  soil.addColorStop(0, css(mix(earth, GERU, 0.18)))
  soil.addColorStop(1, css(mix(earth, KAJAL, 0.3)))
  ctx.fillStyle = soil
  ctx.fillRect(0, fieldY, width, height - fieldY)

  if (assets.grain) {
    ctx.globalCompositeOperation = 'soft-light'
    ctx.globalAlpha = 0.7
    ctx.drawImage(assets.grain, 0, 0, width, height)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }

  if (look.lit) {
    // Lamplight falls on the ground round the lantern, not across the sky.
    const cx = look.lanternX * width
    const reach = Math.max(width * 0.32, 120)
    ctx.save()
    ctx.translate(cx, fieldY + 6)
    ctx.scale(1, 0.32)
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, reach)
    light.addColorStop(0, css(KESAR, 0.34))
    light.addColorStop(0.5, css(KESAR, 0.1))
    light.addColorStop(1, css(KESAR, 0))
    ctx.globalCompositeOperation = 'screen'
    ctx.fillStyle = light
    ctx.fillRect(-reach, -reach, reach * 2, reach * 2)
    ctx.restore()
  }
  // The colours each row of knots needs, worked out once per row.
  const pale: string[] = []
  const heart: string[] = []
  const star: string[] = []
  for (let row = 0; row < assets.rows; row += 1) {
    const local = groundAt(bands, ((row + 0.5) / assets.rows) * height / fieldY)
    pale.push(css(mix(KHADIYA, local, 0.16)))
    heart.push(css(mix(local, KAJAL, 0.25)))
    star.push(css(mix(STAR, local, 0.08)))
  }

  const unit = width / assets.cols
  const rowHeight = height / assets.rows
  const frontY = skyTopY + Math.max(0, look.frost) * (fieldY - skyTopY)
  const soft = rowHeight * 5

  for (const dot of assets.dots) {
    const y = dot.y * height
    if (y < BORDER + 5 || y > fieldY - 8) continue
    const x = dot.x * width
    const reached = smoothstep(0, 1, (frontY - y) / soft + (dot.order - 0.5) * 0.8)
    if (dot.kind === 'trellis') {
      // The printer's trellis: a fine line of dana, faint until the cold reaches it.
      if (dot.order < 0.3 && reached < 0.5) continue
      dana(ctx, x, y, unit * (0.05 + 0.035 * reached) * dot.size, pale[dot.row], 0.12 + 0.6 * reached)
    } else if (dot.kind === 'star') {
      const out = dark * smoothstep(dot.order * 0.6, dot.order * 0.6 + 0.4, dark)
      const colour = reached > 0.5 ? pale[dot.row] : star[dot.row]
      tara(ctx, x, y, unit * (0.34 + 0.06 * reached) * dot.size, dot.turn,
        colour, heart[dot.row], Math.max(0.22 + 0.7 * out, reached))
    } else if (dot.kind === 'heart') {
      // Before the cold it is a ghost of resist; the frost prints it whole.
      buti(ctx, x, y, unit * (0.3 + 0.06 * reached) * dot.size, dot.turn, pale[dot.row],
        reached > 0.4 ? heart[dot.row] : null, 0.1 + 0.85 * reached)
    } else if (reached > 0.6) {
      dana(ctx, x, y, unit * 0.045 * dot.size, pale[dot.row], (reached - 0.6) * 1.2)
    }
  }
  ctx.globalAlpha = 1

  // The crop: seedlings tied three knots at a time, in rows. Frost turns them white one by one.
  const white = css(KHADIYA)
  const leafNow = css(mix(LEAF, earth, 0.35 * dark))
  const soilHeart = css(mix(earth, KAJAL, 0.3))
  const across = unit * 1.25
  const down = Math.max(17, unit * 0.9)
  const lines = Math.max(1, Math.floor((height - fieldY - 10) / down))
  for (let line = 0; line < lines; line += 1) {
    const y = fieldY + 17 + line * down
    for (let i = -1; i * across < width + across; i += 1) {
      const x = (i + (line % 2) * 0.5 + 0.3) * across + (scatter(i, line) - 0.5) * 2.4
      const order = scatter(i + 31, line + 7)
      const bloom = smoothstep(order - 0.08, order + 0.08, look.fieldFrost * 1.08)
      const colour = bloom > 0.5 ? white : leafNow
      const alpha = 0.78 + 0.22 * bloom
      const side = unit * (0.15 + 0.04 * bloom)
      const lean = (scatter(i, line + 3) - 0.5) * 0.5
      knot(ctx, x, y + side * 0.9, side * 0.85, lean, colour, null, alpha)
      knot(ctx, x - side * 1.05, y - side * 0.45, side, lean - 0.5, colour, soilHeart, alpha)
      knot(ctx, x + side * 1.05, y - side * 0.45, side, lean + 0.5, colour, soilHeart, alpha)
      if (bloom > 0.05) {
        // Rime on the soil between the plants.
        knot(ctx, x + across * 0.5, y + (scatter(i, line + 11) - 0.5) * down * 0.7, unit * 0.16, lean, white, null, bloom * 0.85)
        knot(ctx, x + across * 0.27, y + down * 0.42, unit * 0.13, -lean, white, null, bloom * 0.7)
      }
    }
  }

  // The tied border along the top edge: two close rows, the way a veil is finished.
  ctx.globalAlpha = 1
  ctx.fillStyle = css(mix(bands.top, KAJAL, 0.5), 0.6)
  ctx.fillRect(0, 0, width, BORDER)
  const count = Math.max(8, Math.round(width / 11))
  for (let i = 0; i < count; i += 1) {
    const wobble = Math.sin(i * 12.9898) * 0.9
    const x = ((i + 0.5) / count) * width
    knot(ctx, x, 8 + wobble, 4.2, wobble * 0.3, pale[0], heart[0], 0.9)
    knot(ctx, x + width / count / 2, 18 - wobble, 4.2, -wobble * 0.3, pale[0], heart[0], 0.9)
  }

  // The edge of the field, where the crop's danger temperature sits: one tight row of knots.
  ctx.fillStyle = css(mix(GERU, bands.low, 0.2), 0.95)
  ctx.fillRect(0, fieldY - 1.5, width, 3)
  const edge = Math.max(10, Math.round(width / 9))
  for (let i = 0; i < edge; i += 1) {
    const x = ((i + 0.5) / edge) * width
    knot(ctx, x, fieldY + Math.sin(i * 7.31) * 0.7, 3.8, Math.sin(i * 3.7) * 0.4, white, soilHeart, 0.95)
  }
}

/** The weave and the unevenness of hand dyeing, made once for a given size. */
export function makeGrain(width: number, height: number, seed: number): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  let state = seed >>> 0
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  ctx.fillStyle = 'rgb(128 128 128)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const blotches = Math.round((canvas.width * canvas.height) / 2600)
  for (let i = 0; i < blotches; i += 1) {
    const x = random() * canvas.width
    const y = random() * canvas.height
    const radius = 18 + random() * 70
    const tone = random() < 0.5 ? 255 : 0
    const blot = ctx.createRadialGradient(x, y, 0, x, y, radius)
    blot.addColorStop(0, `rgb(${tone} ${tone} ${tone} / ${0.05 + random() * 0.09})`)
    blot.addColorStop(1, `rgb(${tone} ${tone} ${tone} / 0)`)
    ctx.fillStyle = blot
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  // Warp and weft: fine lines that never quite repeat.
  for (let y = 0; y < canvas.height; y += 2) {
    ctx.fillStyle = `rgb(255 255 255 / ${0.02 + random() * 0.05})`
    ctx.fillRect(0, y, canvas.width, 1)
  }
  for (let x = 0; x < canvas.width; x += 2) {
    ctx.fillStyle = `rgb(0 0 0 / ${0.02 + random() * 0.06})`
    ctx.fillRect(x, 0, 1, canvas.height)
  }
  return canvas
}
