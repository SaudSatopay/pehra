/* Writes src/i18n/spoken.hi.json: the Hindi words of every spoken label, by key.
   Run with: node scripts/write-spoken.ts   (Node 22.18 or later reads TypeScript directly) */

import { writeFileSync } from 'node:fs'
import { SPOKEN } from '../src/i18n/spoken.ts'
import { STRINGS } from '../src/i18n/strings.ts'

const spoken = Object.fromEntries(SPOKEN.map((key) => [key, STRINGS.hi[key]]))
writeFileSync(new URL('../src/i18n/spoken.hi.json', import.meta.url), `${JSON.stringify(spoken, null, 1)}\n`)
console.log(`wrote ${SPOKEN.length} spoken labels`)
