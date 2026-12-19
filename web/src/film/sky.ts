/* The film's sky through one night, as indigo dye: the top stays in the vat all night; dusk
   and dawn reach only the horizon, as ochre at evening and a thin saffron line at seven.
   Hours on the night's own scale: 16 is 4 PM, 24 midnight, 31 is 7 AM. */

type RGB = [number, number, number]

const DYE: [hour: number, top: string, mid: string, low: string][] = [
  [16.0, '#1a2257', '#363a64', '#9a6447'],
  [17.0, '#172053', '#2e305b', '#7d4c3d'],
  [18.0, '#141c4b', '#20264f', '#3f3350'],
  [19.0, '#131b46', '#1a2350', '#252d58'],
  [21.0, '#0f1640', '#131b47', '#172150'],
  [24.0, '#0b1132', '#0e1539', '#131b44'],
  [27.0, '#080d27', '#0a102d', '#0e1537'],
  [29.5, '#090e2a', '#0c1332', '#13183d'],
  [30.4, '#101741', '#1c2350', '#3a3557'],
  [31.0, '#172050', '#2f3765', '#93644a'],
  [32.0, '#202b5e', '#4b5379', '#c08c5c'],
  [33.0, '#2b3a70', '#69709a', '#d6ab78'],
]

const parse = (hex: string): RGB => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as RGB
const TABLE = DYE.map(([hour, ...dyes]) => [hour, ...dyes.map(parse)] as [number, RGB, RGB, RGB])

const css = (c: RGB) => `rgb(${c.map((v) => Math.round(v)).join(' ')})`

/** The sky's three dyes at a night-scale hour, as CSS colours. */
export function skyAt(nightHour: number): [top: string, mid: string, low: string] {
  const hour = Math.min(33, Math.max(16, nightHour))
  let i = 1
  while (i < TABLE.length - 1 && TABLE[i][0] < hour) i++
  const [h0, ...a] = TABLE[i - 1]
  const [h1, ...b] = TABLE[i]
  const share = h1 === h0 ? 0 : Math.min(1, Math.max(0, (hour - h0) / (h1 - h0)))
  return a.map((c, k) => css(c.map((v, j) => v + (b[k][j] - v) * share) as RGB)) as [string, string, string]
}
