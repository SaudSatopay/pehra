/* Writes src/i18n/spoken.hi.json: the Hindi words of every spoken label, by key, then the
   Hindi name of every place Pehra knows, as place.<id>.
   Run with: node scripts/write-spoken.ts   (Node 22.18 or later reads TypeScript directly) */

import { readFileSync, writeFileSync } from 'node:fs'
import { SPOKEN } from '../src/i18n/spoken.ts'
import { STRINGS } from '../src/i18n/strings.ts'

const places: { id: string; name_hi: string }[] = JSON.parse(
  readFileSync(new URL('../src/data/places.json', import.meta.url), 'utf-8'),
)
const spoken = {
  ...Object.fromEntries(SPOKEN.map((key) => [key, STRINGS.hi[key]])),
  ...Object.fromEntries(places.map((place) => [`place.${place.id}`, place.name_hi])),
}
writeFileSync(new URL('../src/i18n/spoken.hi.json', import.meta.url), `${JSON.stringify(spoken, null, 1)}\n`)
console.log(`wrote ${SPOKEN.length} spoken labels and ${places.length} place names`)
