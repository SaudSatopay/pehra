import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { player } from '../audio/player'
import { LangProvider } from '../i18n/lang'
import { t } from '../i18n/strings'
import type { Key } from '../i18n/strings'
import { Boundary } from './Boundary'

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
