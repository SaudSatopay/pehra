/* Contrast as WCAG measures it, for checking that a farmer's screen reads in sunlight. */

import type { RGB } from '../cloth/sky'

export type RGBA = { rgb: RGB; alpha: number }

function linear(channel: number): number {
  const c = channel / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export function luminance([r, g, b]: RGB): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

/** The contrast ratio of two colours, 1 to 21. */
export function contrast(a: RGB, b: RGB): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** A translucent colour laid over an opaque one, as a browser paints it. */
export function over({ rgb, alpha }: RGBA, ground: RGB): RGB {
  return rgb.map((channel, i) => channel * alpha + ground[i] * (1 - alpha)) as RGB
}

/** A canvas 'screen' of a translucent colour onto a ground. */
export function screenOver({ rgb, alpha }: RGBA, ground: RGB): RGB {
  return ground.map((g, i) => {
    const screened = 255 - ((255 - g) * (255 - rgb[i])) / 255
    return g + (screened - g) * alpha
  }) as RGB
}

/** Reads '#rrggbb', '#rgb', 'rgb(r g b)', 'rgb(r g b / a)' or 'rgb(r, g, b, a)'. */
export function parseColour(text: string): RGBA | null {
  const value = text.trim()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join('') : hex[1]
    return { rgb: [0, 2, 4].map((at) => parseInt(digits.slice(at, at + 2), 16)) as RGB, alpha: 1 }
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[/,]\s*([\d.]+%?))?\s*\)$/i.exec(value)
  if (rgb) {
    const alpha = rgb[4] === undefined ? 1 : rgb[4].endsWith('%') ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4])
    return { rgb: [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])], alpha }
  }
  return null
}
