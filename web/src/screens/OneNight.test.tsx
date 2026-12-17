import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { NIGHTS, loadReplay } from '../data/replays'
import { degrees } from '../i18n/format'
import { LangProvider } from '../i18n/lang'
import type { Lang } from '../i18n/strings'
import { nightGeometry } from '../night/geometry'
import { OneNight } from './OneNight'

const play = vi.hoisted(() => vi.fn(async () => true))
vi.mock('../audio/player', () => ({
  player: { play, stop: vi.fn(), arm: vi.fn(), isArmed: () => true, subscribe: () => () => {} },
}))
vi.mock('../audio/earcon', () => ({ earcon: vi.fn(async () => {}) }))

beforeEach(() => play.mockClear())

function show(id: string | null, lang: Lang = 'en') {
  return render(
    <LangProvider initial={lang}>
      <OneNight id={id} />
    </LangProvider>,
  )
}

const FROST = 'fatehpur-2026-12-13'

test('dragging the scrubber to 5:30 AM shows that hour’s values', () => {
  show(FROST)
  const slider = screen.getByRole('slider', { name: 'Time of night' })
  fireEvent.change(slider, { target: { value: String(13.5 * 60) } })
  const now = nightGeometry(loadReplay(FROST)!).at(13.5 * 60)
  const readout = screen.getByRole('group', { name: 'Time of night' })
  expect(within(readout).getByText(/5:30\s?am/i)).toBeTruthy()
  expect(within(readout).getByText(`${degrees(now.forecast!)}°C`)).toBeTruthy()
  expect(within(readout).getByText(`${degrees(now.estimate!)}°C`)).toBeTruthy()
  expect(screen.getByRole('img').getAttribute('data-hour')).toBe('5.50')
})

test('the scrubber announces time and temperature, and works from the keyboard', () => {
  show(FROST)
  const slider = screen.getByRole('slider', { name: 'Time of night' }) as HTMLInputElement
  fireEvent.keyDown(slider, { key: 'Home' })
  expect(slider.value).toBe('0')
  fireEvent.keyDown(slider, { key: 'PageUp' })
  expect(slider.value).toBe('60')
  fireEvent.keyDown(slider, { key: 'End' })
  expect(slider.value).toBe(String(17 * 60))
  fireEvent.keyDown(slider, { key: 'PageDown' })
  expect(slider.value).toBe(String(16 * 60))
  const spoken = slider.getAttribute('aria-valuetext')!
  expect(spoken).toMatch(/8:00\s?am/i)
  expect(spoken).toMatch(/Forecast .*°C/)
  expect(spoken).toMatch(/estimate .*°C/)
})

test('tapping the 5:30 PM marker plays the real message and moves the night there', async () => {
  show(FROST)
  fireEvent.click(screen.getByRole('button', { name: 'Pehra speaks at 5:30 PM' }))
  const message = loadReplay(FROST)!.message!
  await waitFor(() => expect(play).toHaveBeenCalledTimes(1))
  expect(play).toHaveBeenCalledWith(expect.objectContaining({ text: message.hi, lang: 'hi' }))
  expect((screen.getByRole('slider') as HTMLInputElement).value).toBe('90')
  expect(screen.getByText(message.hi)).toBeTruthy()
})

test('the message is never played just because the page opened', () => {
  show(FROST)
  expect(play).not.toHaveBeenCalled()
})

test('every night says whether it is a recorded forecast or hindsight', () => {
  for (const night of NIGHTS) {
    const { unmount } = show(night.id)
    const words = night.label === 'HINDSIGHT' ? 'Hindsight' : 'Recorded forecast'
    expect(screen.getAllByText(words).length, night.id).toBeGreaterThan(0)
    expect(screen.getAllByText('Simulated farmer').length, night.id).toBeGreaterThan(0)
    unmount()
  }
})

test('a quiet night has no call to hear and says so', () => {
  show('fatehpur-2026-12-12')
  expect(screen.queryByRole('button', { name: 'Hear the call' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Pehra speaks at 5:30 PM' })).toBeNull()
  expect(screen.getByText('Pehra stayed silent this night. There is no call to hear.')).toBeTruthy()
})

test('the fog night shows what the first run wrongly decided', () => {
  show('fatehpur-2026-01-07')
  const estimate = degrees(loadReplay('fatehpur-2026-01-07')!.first_run!.estimate_mean)
  expect(screen.getByText(new RegExp(`first run called frost.*${estimate.replace('\u2212', '\u2212')}°C`))).toBeTruthy()
})

test('the second thermometer is named beside the reference reading', () => {
  show(FROST)
  expect(screen.getByText('The research farm’s thermometer read \u22120.5°C that morning.')).toBeTruthy()
})

test('the outcome stamp appears on the cloth only once dawn has come', () => {
  const { container } = show(FROST)
  expect(container.querySelector('.stamp')).toBeNull()
  fireEvent.change(screen.getByRole('slider'), { target: { value: String(15.5 * 60) } })
  expect(container.querySelector('.stamp')?.textContent).toContain('Called. Frost came.')
})

test('the page reads in Hindi when Hindi is chosen', () => {
  show(FROST, 'hi')
  expect(screen.getByRole('slider', { name: 'रात का समय' })).toBeTruthy()
  expect(screen.getAllByText('दर्ज अनुमान').length).toBeGreaterThan(0)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('फतेहपुर')
})

test('with no night named, the first night is shown; a wrong name is reported', () => {
  const first = show(null)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Fatehpur')
  first.unmount()
  show('no-such-night')
  expect(screen.getByText('This page is not part of the watch')).toBeTruthy()
})

test('every other night can be reached from this one', () => {
  show(FROST)
  const strip = screen.getByRole('navigation', { name: 'Choose a night' })
  expect(within(strip).getAllByRole('link').length).toBe(NIGHTS.length)
  expect(within(strip).getByRole('link', { current: 'page' })).toBeTruthy()
})
