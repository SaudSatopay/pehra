/* The colour of the cloth through one night, 4 PM to 9 AM. Hours are clock hours (17.5 = 5:30 PM). */

export type RGB = [number, number, number]

/* Night-scale hours: 16 is 4 PM, 24 is midnight, 27 is 3 AM, 33 is 9 AM.
   Three dyes for each hour: the top of the cloth, its middle, and the horizon. The top stays in
   the indigo vat all night; dusk and dawn are dyed into the horizon only, through a band of wine. */
const DYE: [hour: number, top: string, mid: string, low: string][] = [
  [16.0, '#34377c', '#8a4a6a', '#d07a3c'], // late sun on ochre
  [17.5, '#252a6b', '#7b3557', '#c2572b'], // geru at sunset
  [18.4, '#1a2260', '#4a2a5c', '#8c3344'], // the wine minute after
  [19.3, '#141d52', '#1a2460', '#2a2a66'],
  [20.0, '#101a4a', '#162259', '#1a2760'], // neel
  [23.5, '#0b1234', '#0f173f', '#121b47'],
  [26.0, '#080b1e', '#0a0e24', '#0d1230'], // kajal, held through the coldest hours
  [28.5, '#080b1e', '#0a0e24', '#0d1230'],
  [29.8, '#0d1433', '#18204d', '#2b2857'],
  [30.5, '#18214f', '#473363', '#9a4552'],
  [31.0, '#232f66', '#70496f', '#cf7240'], // saffron on the horizon at 7
  [33.0, '#3a4f8c', '#8f7f9c', '#e3b071'],
]

export const NIGHT_START = 16
export const NIGHT_END = 33

export function nightHour(clockHour: number): number {
  const hour = clockHour < 12 ? clockHour + 24 : clockHour
  return Math.min(NIGHT_END, Math.max(NIGHT_START, hour))
}

export function clockHour(nightScaleHour: number): number {
  return nightScaleHour >= 24 ? nightScaleHour - 24 : nightScaleHour
}

function parse(hex: string): RGB {
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as RGB
}

export function mix(a: RGB, b: RGB, share: number): RGB {
  return a.map((channel, i) => channel + (b[i] - channel) * share) as RGB
}

export function css([r, g, b]: RGB, alpha = 1): string {
  return alpha >= 1
    ? `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`
    : `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${alpha.toFixed(3)})`
}

export function smoothstep(from: number, to: number, value: number): number {
  const x = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return x * x * (3 - 2 * x)
}

export type SkyBands = { top: RGB; mid: RGB; low: RGB }

export function skyBands(hour: number): SkyBands {
  const at = nightHour(hour)
  let index = DYE.findIndex(([end]) => at <= end)
  if (index < 1) index = index === 0 ? 1 : DYE.length - 1
  const from = DYE[index - 1]
  const to = DYE[index]
  const share = Math.min(1, Math.max(0, (at - from[0]) / (to[0] - from[0])))
  const band = (slot: 1 | 2 | 3) => mix(parse(from[slot]), parse(to[slot]), share)
  return { top: band(1), mid: band(2), low: band(3) }
}

/** The colour of the middle of the cloth. */
export function skyRgb(hour: number): RGB {
  return skyBands(hour).mid
}

/** The dyed ground at one height: 0 is the top edge, 1 is the horizon. */
export function groundAt({ top, mid, low }: SkyBands, share: number): RGB {
  const at = Math.min(1, Math.max(0, share))
  return at < 0.5 ? mix(top, mid, at / 0.5) : mix(mid, low, (at - 0.5) / 0.5)
}

export function skyColour(hour: number): string {
  return `#${skyRgb(hour).map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`
}

/** 0 by day, 1 in full night. The stars follow this. */
export function darkness(hour: number): number {
  const at = nightHour(hour)
  return smoothstep(17.7, 19.5, at) * (1 - smoothstep(29.9, 31.2, at))
}
