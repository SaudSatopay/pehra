/* Paints a farmer's night: the sky dyed for the hour, indigo at the top and the dusk or dawn
   colour only at the horizon; a few still stars; a fine grain like cloth; and the young crop
   standing dark on the soil, the same seedlings as the night film on the first page. White is
   kept for frost alone: needles of ice grow on the leaves when the frost comes. */

import type { Dot } from './lattice'
import type { Field } from '../film/field'
import { drawFrost } from '../film/frost'
import type { Frost } from '../film/frost'
import { css, darkness, groundAt, skyBands, smoothstep } from './sky'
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

export type ClothAssets = {
  dots: Dot[]
  rows: number
  cols: number
  grain: HTMLCanvasElement | null
  field?: Field
  ice?: Frost
}

const STAR: RGB = [240, 214, 112] // a knot dipped in turmeric before the indigo
const SOIL: RGB = [4, 7, 26] // the crop and the earth at night, as in the night film
const HIMA: RGB = [228, 238, 246] // frost white

export function paintCloth(
  ctx: CanvasRenderingContext2D, width: number, height: number, look: ClothLook, assets: ClothAssets,
) {
  const bands = skyBands(look.hour)
  const dark = darkness(look.hour)
  const fieldY = look.fieldTop * height
  const soilY = height - Math.max(5, height * 0.018)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  // The sky: the hour's three dyes from the top edge to the horizon, exactly as the words on it
  // are measured for contrast (styles/contrast.test.ts). Below the horizon the low dye holds,
  // and the crop stands dark against it.
  const sky = ctx.createLinearGradient(0, 0, 0, fieldY)
  for (let k = 0; k <= 8; k += 1) sky.addColorStop(k / 8, css(groundAt(bands, k / 8)))
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, fieldY)
  ctx.fillStyle = css(bands.low)
  ctx.fillRect(0, fieldY - 1, width, soilY - fieldY + 1)

  // A few stars in the dark hours: small, still, warm.
  for (const dot of assets.dots) {
    if (dot.kind !== 'star' || dot.order >= 0.3) continue
    const y = dot.y * height
    if (y > fieldY * 0.7) continue
    const out = dark * smoothstep(dot.order * 0.8, dot.order * 0.8 + 0.3, dark)
    if (out < 0.02) continue
    ctx.globalAlpha = 0.25 + 0.45 * out
    ctx.fillStyle = css(STAR)
    ctx.beginPath()
    ctx.arc(dot.x * width, y, 0.6 + 0.6 * dot.size, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  if (assets.grain) {
    ctx.globalCompositeOperation = 'soft-light'
    ctx.globalAlpha = 0.55
    ctx.drawImage(assets.grain, 0, 0, width, height)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }

  // The soil, and the seedlings standing on it: the same young plants as the night film, dark
  // against the horizon. White is kept for frost alone: their edges whiten as the frost comes.
  ctx.fillStyle = css(SOIL)
  ctx.fillRect(0, soilY, width, height - soilY)
  if (assets.field) {
    const rime = Math.min(1, Math.max(0, look.fieldFrost))
    ctx.strokeStyle = css(SOIL)
    ctx.lineWidth = 1.6
    ctx.lineCap = 'round'
    ctx.stroke(new Path2D(assets.field.stems))
    ctx.fillStyle = css(SOIL)
    ctx.strokeStyle = css(HIMA, 0.18 + rime * 0.62)
    ctx.lineWidth = 0.7 + rime * 0.5
    for (const leaf of assets.field.leaves) {
      const shape = new Path2D(leaf.d)
      ctx.fill(shape)
      ctx.stroke(shape)
    }
    if (assets.ice && rime > 0) drawFrost(ctx, assets.ice, rime, width, height, false)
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
