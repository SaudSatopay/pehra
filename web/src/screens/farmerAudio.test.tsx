/* test_every_farmer_label_has_audio: on every farmer screen (design 5.8), every control a
   farmer can tap plays a recorded Hindi clip: a label from the spoken list, a place name, or
   the night's own voice note. The one exception is the English switch, for those who read. */

import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { MockInstance } from 'vitest'
import { ApiError } from '../api'
import type { TonightReply } from '../api'
import { player } from '../audio/player'
import { practiceReply } from '../data/practice'
import { PLACES } from '../data/places'
import { SPOKEN } from '../i18n/spoken'
import { keep, keepVoice } from '../offline'
import { FROST_REPLY, fakeApi, phoneWithCache, renderWith, withNight } from '../test/fakeApi'
import { Enrol } from './Enrol'
import { Tonight } from './Tonight'

let play: MockInstance<typeof player.play>

beforeEach(() => {
  play = vi.spyOn(player, 'play').mockResolvedValue(true)
  // The fixture's night is 13 December: the pages are opened that evening.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T20:30:00+05:30') })
  vi.stubGlobal('navigator', {
    ...navigator,
    geolocation: { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 28, longitude: 75 } }) },
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const CLIPS = new Set([
  ...SPOKEN.map((key) => `audio/labels/${key}.mp3`),
  ...PLACES.map((place) => `audio/labels/place.${place.id}.mp3`),
  FROST_REPLY.night!.audio!,
  practiceReply().night!.audio!,
  'blob:kept-voice',
])

const controls = () =>
  [...document.querySelectorAll<HTMLElement>('button, a[href]')].filter((el) => el.getAttribute('lang') !== 'en')

/** Opens the screen afresh for each control, taps it, and lists any control that played no clip. */
async function silentControls(open: () => Promise<void>): Promise<string[]> {
  await open()
  const count = controls().length
  expect(count).toBeGreaterThan(0)
  cleanup()
  const silent: string[] = []
  for (let i = 0; i < count; i += 1) {
    await open()
    const control = controls()[i]
    const name = control.textContent?.trim() || control.getAttribute('aria-label') || control.tagName
    play.mockClear()
    await act(async () => {
      fireEvent.click(control)
    })
    const sources = play.mock.calls.map(([clip]) => clip.src)
    if (!sources.some((src) => src && CLIPS.has(src))) silent.push(name)
    cleanup()
  }
  return silent
}

function tonightWith(reply: TonightReply | ApiError, token = 'tok', last?: TonightReply) {
  return async () => {
    localStorage.clear()
    if (last) {
      keep(token, last)
      phoneWithCache()
      await keepVoice(token, last.night!.evening, last.night!.audio!)
    }
    const tonight = vi.fn(async () => {
      if (reply instanceof ApiError) throw reply
      return reply
    })
    renderWith(<Tonight token={token} />, { api: fakeApi({ tonight }) })
    // The loading screen has a listen button of its own: wait until the page has come.
    await waitFor(() => expect(screen.queryByText('खुल रहा है…')).toBeNull())
    await screen.findByRole('button', { name: 'सुनिए' })
  }
}

const NIGHTS: Record<string, TonightReply | ApiError> = {
  call: FROST_REPLY,
  answered: withNight({ answer: 'done' }),
  heads_up: withNight({ state: 'HEADS_UP', advice: ['water_evening', 'no_hoeing'] }),
  nursery: withNight({ advice: ['water_evening', 'cover_nursery', 'no_hoeing'] }),
  quiet: withNight({ state: 'QUIET', advice: [] }),
  stale: withNight({ state: 'STALE', advice: [], low: null }),
  waiting: { ...FROST_REPLY, night: null },
  morning: { ...FROST_REPLY, night: null, morning: { evening: '2026-12-13', answered: false } },
  missing_link: new ApiError('not_found'),
  not_connected: new ApiError('not_connected'),
  offline: new ApiError('offline'),
}

test.each(Object.entries(NIGHTS))('every control on the farmer’s page speaks a clip: %s', async (_name, reply) => {
  expect(await silentControls(tonightWith(reply))).toEqual([])
})

test('every control on the page kept for when there is no network speaks a clip', async () => {
  expect(await silentControls(tonightWith(new ApiError('offline'), 'tok', FROST_REPLY))).toEqual([])
})

test('every control on the practice page speaks a clip', async () => {
  expect(await silentControls(tonightWith(FROST_REPLY, 'practice'))).toEqual([])
})

async function enrolAt(step: 'where' | 'what' | 'when', wrap: (ui: ReactNode) => ReactNode = (ui) => ui) {
  renderWith(wrap(<Enrol helperKey="key-1" />))
  if (step === 'where') return
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'खेत यहीं है' }))
  })
  if (step === 'what') return
  fireEvent.click(screen.getByRole('button', { name: 'सब्ज़ी' }))
}

test.each(['where', 'what', 'when'] as const)('every control on the farmer’s enrolment steps speaks a clip: %s', async (step) => {
  expect(await silentControls(() => enrolAt(step))).toEqual([])
})
