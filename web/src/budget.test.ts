// @vitest-environment node
/* test_tonight_bundle_under_150kb: a farmer opening their link on a cheap phone over a weak
   signal downloads at most 150 kB of JavaScript, gzipped (build plan, Global Constraints).
   Builds the real app and adds up what the Tonight page loads. */

import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { build } from 'vite'

type Chunk = { file: string; imports?: string[]; dynamicImports?: string[]; isEntry?: boolean }

const root = fileURLToPath(new URL('..', import.meta.url))
const out = mkdtempSync(join(tmpdir(), 'pehra-budget-'))
let manifest: Record<string, Chunk>

beforeAll(async () => {
  // The test runner sets NODE_ENV to 'test', which would bundle React's development build.
  const was = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  try {
    await build({ root, mode: 'production', logLevel: 'silent', build: { outDir: out, emptyOutDir: true, manifest: true } })
  } finally {
    process.env.NODE_ENV = was
  }
  manifest = JSON.parse(readFileSync(join(out, '.vite', 'manifest.json'), 'utf-8'))
}, 120_000)

afterAll(() => rmSync(out, { recursive: true, force: true }))

/** A chunk and everything it imports before it can run. */
function loads(key: string, seen = new Set<string>()): Set<string> {
  if (seen.has(key)) return seen
  seen.add(key)
  for (const next of manifest[key].imports ?? []) loads(next, seen)
  return seen
}

function farmerPage(): string[] {
  return [...new Set([...loads('index.html'), ...loads('src/screens/Tonight.tsx')])].map((key) => manifest[key].file)
}

const gzipped = (file: string) => gzipSync(readFileSync(join(out, file)), { level: 9 }).length

test('the farmer’s page is a piece of its own, loaded only when a link is opened', () => {
  expect(manifest['src/screens/Tonight.tsx']).toBeDefined()
  expect(manifest['index.html'].dynamicImports).toContain('src/screens/Tonight.tsx')
})

test('test_tonight_bundle_under_150kb', () => {
  const total = farmerPage().reduce((sum, file) => sum + gzipped(file), 0)
  expect(total).toBeLessThan(150_000)
})

test('the farmer’s page does not download the recorded nights shown to visitors', () => {
  const code = farmerPage().map((file) => readFileSync(join(out, file), 'utf-8')).join('\n')
  expect(code).not.toContain('fatehpur-2024-12-14')
})

/** The files the service worker keeps on the phone for the farmer's page (vite.config.ts). */
function keptOnPhone(): string[] {
  const code = readFileSync(join(out, 'sw.js'), 'utf-8')
  const list = /\.\.\.(\[[^\]]*\])/.exec(code)
  expect(list, 'sw.js lists the files it keeps').not.toBeNull()
  return JSON.parse(list![1]) as string[]
}

test('the phone keeps everything the farmer’s page needs to open with no network', () => {
  const kept = new Set(keptOnPhone())
  for (const file of farmerPage()) expect(kept, file).toContain(file)
})

test('the fonts a farmer’s phone downloads are cut to what Pehra uses: under 400 KB', () => {
  const fonts = keptOnPhone().filter((file) => file.endsWith('.woff2'))
  expect(fonts.length).toBeGreaterThan(0)
  const total = fonts.reduce((sum, file) => sum + readFileSync(join(out, file)).length, 0)
  expect(total).toBeLessThan(400 * 1024)
})
