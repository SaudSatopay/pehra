/* The colour of the cloth through one night, 4 PM to 9 AM. Hours are clock hours (17.5 = 5:30 PM). */

export type RGB = [number, number, number]

/* Night-scale hours: 16 is 4 PM, 24 is midnight, 27 is 3 AM, 33 is 9 AM. */
const DYE: [number, string][] = [
  [16.0, '#c0683f'], // late sun on ochre
  [17.5, '#b5532e'], // geru
  [18.4, '#6e2f48'], // the wine minute after sunset
  [19.3, '#1f2763'],
  [20.0, '#162259'], // neel
  [23.5, '#0f173f'],
  [26.0, '#0a0e24'], // kajal, held through the coldest hours
  [28.5, '#0a0e24'],
  [29.8, '#131d44'],
  [30.5, '#33456b'],
  [31.0, '#5c6f8f'], // ash-blue at 7
  [33.0, '#8194ac'],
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

export function skyRgb(hour: number): RGB {
  const at = nightHour(hour)
  for (let i = 1; i < DYE.length; i += 1) {
    const [end, endHex] = DYE[i]
    if (at <= end) {
      const [start, startHex] = DYE[i - 1]
      return mix(parse(startHex), parse(endHex), (at - start) / (end - start))
    }
  }
  return parse(DYE[DYE.length - 1][1])
}

export function skyColour(hour: number): string {
  return `#${skyRgb(hour).map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`
}

/** 0 by day, 1 in full night. The stars follow this. */
export function darkness(hour: number): number {
  const at = nightHour(hour)
  return smoothstep(17.7, 19.5, at) * (1 - smoothstep(29.9, 31.2, at))
}

/** The saffron line along the horizon at dusk and again at dawn, 0 to 1. */
export function horizonGlow(hour: number): number {
  const at = nightHour(hour)
  const dusk = Math.max(0, 1 - Math.abs(at - 17.9) / 1.5)
  const dawn = Math.max(0, 1 - Math.abs(at - 30.7) / 1.1)
  return Math.max(dusk * 0.8, dawn)
}
