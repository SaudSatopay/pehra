/* Paints the night as a length of tie-dyed cloth.
   Sky: a dyed ground whose colour follows the hour. Knots: pale resist dots, sparse as stars,
   then filling in from the top as the air cools. Field: the border band at the foot of the cloth. */

import type { Dot } from './lattice'
import { css, darkness, horizonGlow, mix, skyRgb, smoothstep } from './sky'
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
const EARTH: RGB = [98, 40, 24]
const GERU: RGB = [181, 83, 46]
const KESAR: RGB = [242, 162, 12]

export const BORDER = 26 // the tied border along the top edge, in px

function knot(
  ctx: CanvasRenderingContext2D, x: number, y: number, side: number, turn: number,
  pale: string, heart: string, alpha: number,
) {
  if (alpha <= 0.01 || side <= 0.3) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  ctx.fillStyle = pale
  ctx.globalAlpha = alpha * 0.17 // dye that crept under the thread
  ctx.beginPath()
  ctx.roundRect(-side * 0.95, -side * 0.95, side * 1.9, side * 1.9, side * 0.6)
  ctx.fill()
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.roundRect(-side / 2, -side / 2, side, side, side * 0.3)
  ctx.fill()
  ctx.fillStyle = heart // the pinch of cloth the dye still reached
  ctx.globalAlpha = alpha * 0.9
  ctx.beginPath()
  ctx.roundRect(-side * 0.17, -side * 0.15, side * 0.34, side * 0.34, side * 0.1)
  ctx.fill()
  ctx.restore()
}

export function paintCloth(
  ctx: CanvasRenderingContext2D, width: number, height: number, look: ClothLook, assets: ClothAssets,
) {
  const sky = skyRgb(look.hour)
  const dark = darkness(look.hour)
  const fieldY = look.fieldTop * height
  const skyTopY = look.skyTop * height
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  // The dyed ground: a little deeper at the top where the cloth was dipped longest.
  const ground = ctx.createLinearGradient(0, 0, 0, fieldY)
  ground.addColorStop(0, css(mix(sky, KAJAL, 0.3)))
  ground.addColorStop(0.72, css(sky))
  ground.addColorStop(1, css(mix(sky, KHADIYA, 0.07)))
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, width, fieldY)

  const glow = horizonGlow(look.hour)
  if (glow > 0.01) {
    const band = ctx.createLinearGradient(0, fieldY - height * 0.34, 0, fieldY)
    band.addColorStop(0, css(KESAR, 0))
    band.addColorStop(1, css(KESAR, 0.5 * glow))
    ctx.fillStyle = band
    ctx.fillRect(0, fieldY - height * 0.34, width, height * 0.34)
  }

  // The field: the border band of the veil, in earth.
  const earth = mix(mix(EARTH, KAJAL, 0.42 * dark), sky, 0.12)
  const soil = ctx.createLinearGradient(0, fieldY, 0, height)
  soil.addColorStop(0, css(mix(earth, GERU, 0.16)))
  soil.addColorStop(1, css(mix(earth, KAJAL, 0.35)))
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
    const cx = look.lanternX * width
    const reach = Math.max(width * 0.62, height * 0.5)
    const light = ctx.createRadialGradient(cx, fieldY, 0, cx, fieldY, reach)
    light.addColorStop(0, css(KESAR, 0.46))
    light.addColorStop(0.35, css(KESAR, 0.16))
    light.addColorStop(1, css(KESAR, 0))
    ctx.globalCompositeOperation = 'screen'
    ctx.fillStyle = light
    ctx.fillRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'source-over'
  }

  const pale = css(mix(KHADIYA, sky, 0.1))
  const heart = css(mix(sky, KAJAL, 0.2))
  const unit = width / assets.cols
  const rowHeight = height / assets.rows
  const frontY = skyTopY + Math.max(0, look.frost) * (fieldY - skyTopY)
  const soft = rowHeight * 2.2

  for (const dot of assets.dots) {
    const x = dot.x * width
    const y = dot.y * height
    if (y < BORDER + 6) continue
    if (y > fieldY + 5) {
      // Frost on the field itself: scattered, whiter, a little larger.
      const bloom = smoothstep(dot.order - 0.08, dot.order + 0.08, look.fieldFrost * 1.08)
      knot(ctx, x, y, unit * 0.42 * dot.size * (0.6 + 0.4 * bloom), dot.turn,
        css(KHADIYA), css(mix(earth, KAJAL, 0.2)), bloom)
      continue
    }
    if (y > fieldY - 7) continue // keep the edge of the field clear for its own border
    const reached = smoothstep(0, 1, (frontY - y) / soft + (dot.order - 0.5) * 0.9)
    if (dot.kind === 'star') {
      const alpha = Math.max(dark * (0.55 + 0.45 * dot.order), reached)
      knot(ctx, x, y, unit * 0.34 * dot.size, dot.turn, pale, heart, alpha)
    } else if (dot.kind === 'trellis') {
      knot(ctx, x, y, unit * 0.36 * dot.size * (0.5 + 0.5 * reached), dot.turn, pale, heart, reached * 0.95)
    } else {
      knot(ctx, x, y, unit * 0.24 * dot.size * (0.5 + 0.5 * reached), dot.turn, pale, heart, reached * 0.62)
    }
  }

  // The tied border along the top edge: two close rows, the way a veil is finished.
  ctx.fillStyle = css(mix(sky, KAJAL, 0.45), 0.55)
  ctx.fillRect(0, 0, width, BORDER)
  const count = Math.max(8, Math.round(width / 11))
  for (let i = 0; i < count; i += 1) {
    const wobble = Math.sin(i * 12.9898) * 0.9
    const x = ((i + 0.5) / count) * width
    knot(ctx, x, 8 + wobble, 4.2, wobble * 0.3, pale, heart, 0.9)
    knot(ctx, x + width / count / 2, 18 - wobble, 4.2, -wobble * 0.3, pale, heart, 0.9)
  }

  // The edge of the field: one tight row of knots on an ochre line.
  ctx.fillStyle = css(mix(GERU, sky, 0.25 * dark), 0.95)
  ctx.fillRect(0, fieldY - 1.5, width, 3)
  const edge = Math.max(10, Math.round(width / 9))
  for (let i = 0; i < edge; i += 1) {
    const x = ((i + 0.5) / edge) * width
    knot(ctx, x, fieldY + Math.sin(i * 7.31) * 0.7, 3.6, Math.sin(i * 3.7) * 0.4, pale, css(earth), 0.92)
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
