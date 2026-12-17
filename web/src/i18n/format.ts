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

/** "5:30 PM" in India time, from an ISO instant or epoch milliseconds. */
export function clock(when: string | number, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALE[lang], {
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: IST, numberingSystem: 'latn',
  }).format(new Date(when))
}

/** One decimal with a true minus sign: -0.4 becomes "−0.4". */
export function degrees(value: number, digits = 1): string {
  const fixed = value.toFixed(digits)
  const zero = (0).toFixed(digits)
  if (fixed === `-${zero}`) return zero
  return fixed.replace('-', '\u2212')
}
