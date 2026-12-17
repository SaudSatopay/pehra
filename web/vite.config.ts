import { createHash } from 'node:crypto'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

type Built = {
  type: 'chunk' | 'asset'
  fileName: string
  code?: string
  imports?: string[]
  facadeModuleId?: string | null
  viteMetadata?: { importedCss: Set<string>; importedAssets: Set<string> }
}

/** Writes into sw.js the files the farmer's page needs, so the phone keeps exactly those:
    the app's entry, the Tonight screen, what they import, their styles and the fonts. */
function keepFarmerPage(): Plugin {
  return {
    name: 'pehra-keep-farmer-page',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.values(bundle) as unknown as Built[]
      const byName = new Map(files.map((file) => [file.fileName, file]))
      const needed = new Set<string>()
      const take = (name: string) => {
        const file = byName.get(name)
        if (!file || needed.has(name)) return
        needed.add(name)
        file.imports?.forEach(take)
        file.viteMetadata?.importedCss.forEach((css) => needed.add(css))
      }
      for (const file of files) {
        const from = file.facadeModuleId?.replaceAll('\\', '/') ?? ''
        if (from.endsWith('/index.html') || from.endsWith('/src/main.tsx') || from.endsWith('/src/screens/Tonight.tsx')) {
          take(file.fileName)
        }
      }
      // A farmer's page opens in Hindi: keep the Devanagari fonts. Latin comes when English is chosen.
      for (const file of files) if (/anek-devanagari.*\.woff2$/.test(file.fileName)) needed.add(file.fileName)
      const list = [...needed].sort()
      const sw = byName.get('sw.js')
      if (!sw?.code) throw new Error('sw.js was not built')
      const build = createHash('sha256').update(list.join('\n')).digest('hex').slice(0, 12)
      sw.code = sw.code
        .replaceAll('__PEHRA_PRECACHE__', JSON.stringify(list))
        .replaceAll('__PEHRA_BUILD__', JSON.stringify(build))
    },
  }
}

export default defineConfig({
  plugins: [react(), keepFarmerPage()],
  base: './',
  build: {
    rolldownOptions: {
      input: { main: 'index.html', sw: 'src/sw.ts' },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: false,
  },
})
