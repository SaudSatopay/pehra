import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { player } from '../audio/player'
import { LangProvider } from '../i18n/lang'
import { t } from '../i18n/strings'
import type { Key } from '../i18n/strings'
import { Boundary } from './Boundary'
import { watchStaleBuild } from './stale'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function Broken(): never {
  throw new Error('a chunk that did not download, or a reply the page did not expect')
}

test('a page that fails to draw says so aloud and offers to open again, instead of going blank', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const play = vi.spyOn(player, 'play').mockResolvedValue(true)
  const reload = vi.fn()
  vi.stubGlobal('location', { ...window.location, reload })
  render(
    <LangProvider force="hi">
      <Boundary>
        <Broken />
      </Boundary>
    </LangProvider>,
  )
  expect(screen.getByRole('alert').textContent).toContain('यह पन्ना ठीक से नहीं खुला')
  fireEvent.click(screen.getByRole('button', { name: 'सुनिए' }))
  expect(play.mock.calls.at(-1)![0]).toMatchObject({ src: 'audio/labels/page.broken.mp3', lang: 'hi' })
  fireEvent.click(screen.getByRole('button', { name: 'फिर कोशिश कीजिए' }))
  expect(reload).toHaveBeenCalled()
})

test('a word the page has no translation for shows its key, not a crash', () => {
  expect(t('no.such.words' as Key, 'hi')).toBe('no.such.words')
})

// After a new copy of the site goes up, a visitor whose browser kept the old page asks for pieces
// that are gone. The page fetches itself fresh, once; only if that fails too does it say so.
function Stale(): never {
  throw new TypeError('Failed to fetch dynamically imported module: https://x/assets/Landing-old.js')
}

test('a piece of an older copy of the site that is gone: the page opens itself fresh, once', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  sessionStorage.clear()
  const reload = vi.fn()
  vi.stubGlobal('location', { ...window.location, reload })
  render(
    <LangProvider force="en">
      <Boundary>
        <Stale />
      </Boundary>
    </LangProvider>,
  )
  expect(reload).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('if the fresh copy fails the same way, it does not reload again: it says the page did not open', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  sessionStorage.clear()
  const reload = vi.fn()
  vi.stubGlobal('location', { ...window.location, reload })
  const page = (
    <LangProvider force="en">
      <Boundary>
        <Stale />
      </Boundary>
    </LangProvider>
  )
  render(page).unmount()
  render(page)
  expect(reload).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('alert')).toBeTruthy()
})

test("Vite's own word that a piece failed to preload opens the page fresh once, and not twice", () => {
  sessionStorage.clear()
  const reload = vi.fn()
  vi.stubGlobal('location', { ...window.location, reload })
  const stop = watchStaleBuild()
  const first = new Event('vite:preloadError', { cancelable: true })
  window.dispatchEvent(first)
  expect(reload).toHaveBeenCalledTimes(1)
  expect(first.defaultPrevented).toBe(true)
  const second = new Event('vite:preloadError', { cancelable: true })
  window.dispatchEvent(second)
  expect(reload).toHaveBeenCalledTimes(1)
  expect(second.defaultPrevented).toBe(false)
  stop()
})
