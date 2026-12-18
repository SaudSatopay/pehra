/* Paints the night as a length of dyed and block-printed cloth.
   Sky: an indigo ground printed indigo on indigo with keri, by hand. Stars: a few small resist
   knots. The hour's colour (madder, ochre) is printed only in the border at the horizon, the way
   a sari's pallu carries it. Field: the band at the foot of the cloth, the crop tied into it three
   knots to a seedling. White is kept for frost alone. */

import type { Dot } from './lattice'
import { css, darkness, mix, skyBands, smoothstep } from './sky'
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
const NEEL: RGB = [16, 26, 74] // the indigo vat
const PRINT: RGB = [104, 124, 196] // indigo printed over indigo: a shade, not a colour
const FROST_BLUE: RGB = [150, 170, 200] // the print where the cold has come: greyer, never white
const MADDER: RGB = [150, 46, 38] // al, the madder red of a printed border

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

/** A keri (mango, the paisley of every dabu block): a teardrop whose tip curls over. */
function keri(
  ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, flip: boolean,
  ink: string, alpha: number,
) {
  if (alpha <= 0.01 || r <= 0.8) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  if (flip) ctx.scale(-1, 1)
  ctx.globalAlpha = alpha
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.moveTo(r * 0.15, -r * 1.05) // the curled tip
  ctx.bezierCurveTo(r * 0.75, -r * 0.95, r * 0.95, -r * 0.1, r * 0.62, r * 0.45)
  ctx.bezierCurveTo(r * 0.35, r * 0.95, -r * 0.55, r * 0.98, -r * 0.72, r * 0.35)
  ctx.bezierCurveTo(-r * 0.9, -r * 0.2, -r * 0.35, -r * 0.55, r * 0.05, -r * 0.5)
  ctx.bezierCurveTo(r * 0.3, -r * 0.48, r * 0.32, -r * 0.8, r * 0.15, -r * 1.05)
  ctx.closePath()
  ctx.fill()
  // The block's carved inner line: a resist left by the wood, so it shows the ground through.
  ctx.globalCompositeOperation = 'destination-out'
  ctx.globalAlpha = alpha * 0.55
  ctx.beginPath()
  ctx.ellipse(-r * 0.08, r * 0.22, r * 0.34, r * 0.4, 0.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** One dana: the smallest dot of a printed trellis. */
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

/** The printed border at the horizon, like the pallu of a sari: the hour's dye lives here only. */
function pallu(
  ctx: CanvasRenderingContext2D, width: number, top: number, depth: number, ground: RGB, sky: RGB,
) {
  const ink = css(mix(ground, KAJAL, 0.5))
  const rule = css(mix(ground, KESAR, 0.35))
  ctx.globalAlpha = 1
  ctx.fillStyle = css(ground)
  ctx.fillRect(0, top, width, depth)
  // Kangura: the stepped battlement that every Rajasthani border bites into the field with.
  const tooth = Math.max(14, depth * 0.62)
  ctx.beginPath()
  for (let x = -tooth / 2; x < width + tooth; x += tooth) {
    const lift = depth * 0.34
    ctx.moveTo(x, top + 1)
    ctx.lineTo(x + tooth * 0.2, top + 1)
    ctx.lineTo(x + tooth * 0.2, top - lift * 0.5)
    ctx.lineTo(x + tooth * 0.35, top - lift * 0.5)
    ctx.lineTo(x + tooth * 0.35, top - lift)
    ctx.lineTo(x + tooth * 0.65, top - lift)
    ctx.lineTo(x + tooth * 0.65, top - lift * 0.5)
    ctx.lineTo(x + tooth * 0.8, top - lift * 0.5)
    ctx.lineTo(x + tooth * 0.8, top + 1)
  }
  ctx.fill()
  // Two printed rules, each a separate pass of the block, so neither is quite straight.
  ctx.fillStyle = rule
  ctx.globalAlpha = 0.8
  ctx.fillRect(0, top + depth * 0.14, width, 1.6)
  ctx.fillRect(0, top + depth * 0.86 + 0.8, width, 1.6)
  // Between them a running chain of lozenges and dots, printed dark into the dye.
  const step = depth * 0.9
  ctx.fillStyle = ink
  for (let i = 0, x = step / 2; x < width + step; i += 1, x += step) {
    const y = top + depth * 0.5 + (scatter(i, 3) - 0.5) * 1.2
    const s = depth * 0.2
    ctx.globalAlpha = 0.62 + scatter(i, 9) * 0.3
    ctx.beginPath()
    ctx.moveTo(x, y - s)
    ctx.lineTo(x + s * 0.8, y)
    ctx.lineTo(x, y + s)
    ctx.lineTo(x - s * 0.8, y)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.arc(x + step / 2, y, s * 0.28, 0, Math.PI * 2)
    ctx.fill()
  }
  // A thin dark line where the border meets the night, the edge of the dip.
  ctx.globalAlpha = 0.5
  ctx.fillStyle = css(mix(sky, KAJAL, 0.4))
  ctx.fillRect(0, top + depth - 1, width, 1)
  ctx.globalAlpha = 1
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

  // The ground is neel, all night: one indigo, dipped again and again, deepest at the top. Each
  // dip leaves a wavering tide-mark. The hour's colour does not wash across it; it lives in the
  // border at the horizon (pallu, below).
  const neel = mix(bands.top, NEEL, 0.35)
  const dips = 7
  for (let k = 0; k < dips; k += 1) {
    const top = (k / dips) * fieldY
    const colour = mix(neel, KAJAL, 0.3 * (1 - k / (dips - 1)))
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
      ctx.strokeStyle = css(mix(colour, KAJAL, 0.45), 0.5)
      ctx.lineWidth = 1.2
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

  // The sky's print: keri stamped indigo on indigo by hand, so no two sit quite alike. Some are
  // pressed hard, some light, some printed twice a hair apart; a few the printer missed.
  const unit = width / assets.cols
  const rowHeight = height / assets.rows
  const frontY = skyTopY + Math.max(0, look.frost) * (fieldY - skyTopY)
  const soft = rowHeight * 5
  const depth = Math.min(46, Math.max(22, height * 0.07))
  const palluTop = fieldY - depth
  // The jaal: an ogee net, two sinuous lines to a column swinging in turn, as one block prints it.
  const w = Math.min(48, Math.max(26, width / 12))
  const h = w * 1.2
  const netTop = BORDER + 2
  const tint = (y: number) => {
    const local = mix(neel, KAJAL, 0.3 * (1 - y / fieldY))
    // The cold, where it has come, greys the print a little; it never whitens the sky.
    const reached = smoothstep(0, 1, (frontY - y) / soft)
    return mix(local, mix(PRINT, FROST_BLUE, reached * 0.6), 0.11 + 0.06 * reached)
  }
  ctx.lineWidth = 1.2
  for (let i = -1; i * w < width + w; i += 1) {
    const sign = i % 2 === 0 ? 1 : -1
    ctx.strokeStyle = css(tint(fieldY * 0.5))
    ctx.globalAlpha = 0.45 + scatter(i, 2) * 0.2
    ctx.beginPath()
    for (let y = netTop; y <= palluTop; y += 6) {
      const x = i * w + (w / 2) * 0.96 * Math.sin((Math.PI * y) / h) * sign + (scatter(i, 4) - 0.5) * 1.5
      if (y === netTop) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  // A keri in each cell of the net, stamped by hand: some pressed hard, some light, some printed
  // twice a hair apart, a few the printer missed.
  for (let k = 0; 2 * h * k < palluTop; k += 1) {
    for (let i = -1; i * w < width + w; i += 1) {
      // Between lines i and i + 1 the cells open where the two swing apart: half a drop apart.
      const odd = ((i % 2) + 2) % 2 === 1
      const y = (odd ? h / 2 : (3 * h) / 2) + 2 * h * k
      if (y < netTop + h * 0.45 || y > palluTop - h * 0.5) continue
      const press = scatter(i + 40, k)
      if (press > 0.95) continue
      const x = i * w + w / 2 + (scatter(i, k + 5) - 0.5) * 2.5
      const r = w * 0.5 * (0.92 + scatter(k, i) * 0.12)
      const turn = 0.18 + (press - 0.5) * 0.12
      const ink = css(tint(y))
      keri(ctx, x, y + (scatter(k + 2, i) - 0.5) * 2, r, turn, odd, ink, 0.6 + press * 0.35)
      if (press > 0.8) keri(ctx, x + 1.6, y - 1.2, r, turn, odd, ink, 0.25)
      // The knot of the net where its lines meet, under the cell.
      dana(ctx, x, y + h, w * 0.07, ink, 0.7)
    }
  }
  // Stars: a few small resist knots tied before the dyeing, a little straw left in each.
  for (const dot of assets.dots) {
    if (dot.kind !== 'star' || dot.order >= 0.45) continue
    const y0 = dot.y * height
    if (y0 < BORDER + 6 || y0 > palluTop - 10) continue
    const local = mix(neel, KAJAL, 0.3 * (1 - y0 / fieldY))
    const out = dark * smoothstep(dot.order * 0.8, dot.order * 0.8 + 0.3, dark)
    knot(ctx, dot.x * width, y0, unit * 0.08 * (0.8 + 0.4 * dot.size), dot.turn,
      css(mix(STAR, local, 0.3)), null, 0.3 + 0.6 * out)
  }
  ctx.globalAlpha = 1

  // The hour's dye, printed as a border at the horizon: madder and ochre at dusk and dawn, a
  // deeper indigo border in the dark.
  const dye = mix(bands.low, MADDER, 0.25 * (1 - dark))
  pallu(ctx, width, palluTop, depth, mix(dye, mix(neel, KAJAL, 0.15), 0.55 * dark), neel)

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

  // The crop: seedlings tied three knots at a time, in rows. White is kept for frost alone: a
  // plant turns white only when the frost takes it.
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

  // The selvedge along the top edge: a narrow band printed in a deeper indigo.
  ctx.globalAlpha = 1
  ctx.fillStyle = css(mix(neel, KAJAL, 0.55))
  ctx.fillRect(0, 0, width, BORDER)
  const ink = css(mix(neel, PRINT, 0.2))
  const count = Math.max(8, Math.round(width / 14))
  for (let i = 0; i < count; i += 1) {
    const x = ((i + 0.5) / count) * width
    dana(ctx, x, BORDER * 0.5 + (scatter(i, 1) - 0.5), 2.2, ink, 0.75)
    dana(ctx, x + width / count / 2, BORDER * 0.5, 1.1, ink, 0.6)
  }
  ctx.globalAlpha = 0.7
  ctx.fillStyle = ink
  ctx.fillRect(0, BORDER - 3, width, 1.2)

  // The edge of the field, where the crop's danger temperature sits: one tight row of knots,
  // earth-coloured until the frost comes, then white.
  ctx.globalAlpha = 1
  const edgeKnot = css(mix(mix(GERU, KESAR, 0.3), KHADIYA, look.fieldFrost))
  const edge = Math.max(10, Math.round(width / 9))
  for (let i = 0; i < edge; i += 1) {
    const x = ((i + 0.5) / edge) * width
    knot(ctx, x, fieldY + 2 + Math.sin(i * 7.31) * 0.7, 3.8, Math.sin(i * 3.7) * 0.4, edgeKnot, soilHeart, 0.95)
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
