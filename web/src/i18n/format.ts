import type { Lang } from './strings'

const LOCALE: Record<Lang, string> = { en: 'en-IN', hi: 'hi-IN' }
const IST = 'Asia/Kolkata'

/** "13 December 2026" or "13 दिसंबर 2026". Takes an ISO date such as 2026-12-13. */
export function longDate(isoDate: string, lang: Lang): string {
  const day = new Date(`${isoDate.slice(0, 10)}T12:00:00+05:30`)
  return new Intl.DateTimeFormat(LOCALE[lang], {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: IST, numberingSystem: 'latn',
  }).format(day)
}

/** "13 Dec" or "13 दिस॰". */
export function shortDate(isoDate: string, lang: Lang): string {
  const day = new Date(`${isoDate.slice(0, 10)}T12:00:00+05:30`)
  return new Intl.DateTimeFormat(LOCALE[lang], {
    day: 'numeric', month: 'short', timeZone: IST, numberingSystem: 'latn',
  }).format(day)
}

/** "5:30 pm" in India time, from an ISO instant or epoch milliseconds.
    Hindi names the part of the day the way people say it: "शाम 5:30", "रात 2:00". */
export function clock(when: string | number, lang: Lang): string {
  const at = new Date(when)
  if (lang === 'en') {
    return new Intl.DateTimeFormat(LOCALE.en, {
      hour: 'numeric', minute: '2-digit', hour12: true, timeZone: IST, numberingSystem: 'latn',
    }).format(at)
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: IST,
  }).formatToParts(at)
  const hour = Number(parts.find((part) => part.type === 'hour')?.value)
  const minute = parts.find((part) => part.type === 'minute')?.value ?? '00'
  const part = hour >= 4 && hour < 12 ? 'सुबह' : hour >= 12 && hour < 16 ? 'दोपहर' : hour >= 16 && hour < 20 ? 'शाम' : 'रात'
  return `${part} ${hour % 12 || 12}:${minute}`
}

/** An hour on a chart's axis: "6 pm", or in Hindi "शाम 6". */
export function hourLabel(when: string | number, lang: Lang): string {
  const at = new Date(when)
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: IST }).format(at))
  if (lang === 'en') return `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`
  const part = hour >= 4 && hour < 12 ? 'सुबह' : hour >= 12 && hour < 16 ? 'दोपहर' : hour >= 16 && hour < 20 ? 'शाम' : 'रात'
  return `${part} ${hour % 12 || 12}`
}

/** One decimal with a true minus sign: -0.4 becomes "−0.4". */
export function degrees(value: number, digits = 1): string {
  const fixed = value.toFixed(digits)
  const zero = (0).toFixed(digits)
  if (fixed === `-${zero}`) return zero
  return fixed.replace('-', '\u2212')
}
