import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from '../api'
import type { Api } from '../api'
import { player } from '../audio/player'
import { FROST_REPLY, fakeApi, phoneWithCache, renderWith, withNight } from '../test/fakeApi'
import { Tonight } from './Tonight'

let play: ReturnType<typeof vi.spyOn>

/** India time, as the farmer's phone would show it. */
const at = (time: string) => vi.setSystemTime(new Date(`${time}+05:30`))

beforeEach(() => {
  play = vi.spyOn(player, 'play').mockResolvedValue(true)
  // The fixture's night is 13 December; the page is opened that evening unless a test says.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T20:30:00+05:30') })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function open(reply = FROST_REPLY, api = fakeApi({ tonight: vi.fn(async () => reply) })) {
  renderWith(<Tonight token="tok" />, { api })
  await screen.findByTestId('verdict')
  return api
}

test('a frost night shows one word, the likely low, the message and the two answers', async () => {
  await open()
  const verdict = screen.getByTestId('verdict')
  expect(within(verdict).getByText('पाला')).toBeTruthy()
  expect(within(verdict).getByText('करीब 1°')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'सुनिए' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'कर दिया' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'नहीं कर पाऊँगा' })).toBeTruthy()
  expect(screen.getByText('रामलाल जी का खेत')).toBeTruthy()
})

test('listen and done have drawn pictures', async () => {
  await open()
  for (const name of ['सुनिए', 'कर दिया']) {
    const button = screen.getByRole('button', { name })
    const drawing = button.querySelector('svg.mandana')
    expect(drawing, name).toBeTruthy()
    expect(drawing!.querySelectorAll('path, circle').length, name).toBeGreaterThanOrEqual(3)
    expect(button.textContent!.replace(/[^\p{L}]/gu, '').length, name).toBeGreaterThan(1)
  }
})

test('listen plays the recorded message, falling back to its words', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'सुनिए' }))
  expect(play).toHaveBeenCalledWith({
    src: 'https://bucket.example/voice/abc.mp3', text: 'नमस्कार रामलाल जी। पहरा की तरफ़ से।', lang: 'hi',
  })
})

test('each thing to do says itself aloud on a tap', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'सिंचाई' }))
  expect(play.mock.calls.at(-1)![0]).toMatchObject({ src: 'audio/labels/farmer.advice.water_evening.say.mp3', lang: 'hi' })
  expect((play.mock.calls.at(-1)![0] as { text: string }).text).toContain('हल्की सिंचाई')
})

test('confirm button becomes a stamp', async () => {
  const api = await open()
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'कर दिया' }))
  })
  expect(api.confirm).toHaveBeenCalledWith('tok', 'done')
  expect(screen.queryByRole('button', { name: 'कर दिया' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'नहीं कर पाऊँगा' })).toBeNull()
  const stamp = screen.getByRole('status')
  expect(stamp.textContent).toContain('पहरा जारी है। सो जाइए।')
  expect(within(stamp).queryByRole('button')).toBeNull()
  expect(play.mock.calls.at(-1)![0]).toMatchObject({ text: 'पहरा जारी है। सो जाइए।' })
})

test('cannot is stamped too, and says the neighbour will be told', async () => {
  const api = await open()
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'नहीं कर पाऊँगा' }))
  })
  expect(api.confirm).toHaveBeenCalledWith('tok', 'cannot')
  expect(screen.getByRole('status').textContent).toContain('पड़ोसी')
})

test('a tap that does not reach Pehra keeps the buttons and says to tap again', async () => {
  const api = fakeApi({
    tonight: vi.fn(async () => FROST_REPLY),
    confirm: vi.fn(async () => {
      throw new ApiError('offline')
    }),
  })
  await open(FROST_REPLY, api)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'कर दिया' }))
  })
  expect(screen.getByRole('button', { name: 'कर दिया' })).toBeTruthy()
  expect(screen.getByRole('alert').textContent).toContain('फिर दबाइए')
})

test('a night already answered opens on its stamp', async () => {
  await open(withNight({ answer: 'done' }))
  expect(screen.queryByRole('button', { name: 'कर दिया' })).toBeNull()
  expect(screen.getByRole('status').textContent).toContain('पहरा जारी है')
})

test('frost and safe states differ in word, shape and colour', async () => {
  await open()
  const frost = screen.getByTestId('verdict')
  const looks = (el: HTMLElement) => [el.querySelector('.sky-verdict__word')!.textContent, el.dataset.shape, el.dataset.tone]
  const frostLooks = looks(frost)
  document.body.innerHTML = ''
  await open(withNight({ state: 'QUIET', low: 6, advice: [], message: null, audio: null }))
  const safeLooks = looks(screen.getByTestId('verdict'))
  expect(frostLooks[0]).toBe('पाला')
  expect(safeLooks[0]).toBe('चैन')
  for (const i of [1, 2]) {
    expect(frostLooks[i]).toBeTruthy()
    expect(safeLooks[i]).toBeTruthy()
    expect(frostLooks[i]).not.toBe(safeLooks[i])
  }
  expect(screen.queryByRole('button', { name: 'कर दिया' })).toBeNull()
})

test('a heads-up asks for care but has nothing to confirm', async () => {
  await open(withNight({ state: 'HEADS_UP', low: 3, message: { kind: 'heads_up', hi: 'सावधान रहिए।', en: 'Take care.' } }))
  expect(within(screen.getByTestId('verdict')).getByText('सावधान')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'कर दिया' })).toBeNull()
  expect(screen.getByRole('button', { name: 'सुनिए' })).toBeTruthy()
})

test('before the evening watch the page says when Pehra will look', async () => {
  at('2026-12-13T14:00:00')
  await open({ ...FROST_REPLY, night: null, week: [] })
  expect(screen.getByTestId('verdict').textContent).toContain('4:30')
})

test('the morning question has two drawn leaves and is answered with one tap', async () => {
  const api = await open({ ...FROST_REPLY, night: null, morning: { evening: '2026-12-13', answered: false } })
  expect(screen.getByText('सुबह खेत में पाला था?')).toBeTruthy()
  const frost = screen.getByRole('button', { name: 'पाला था' })
  const clear = screen.getByRole('button', { name: 'पाला नहीं था' })
  expect(frost.querySelector('svg.mandana')).toBeTruthy()
  expect(clear.querySelector('svg.mandana')).toBeTruthy()
  await act(async () => {
    fireEvent.click(frost)
  })
  expect(api.morning).toHaveBeenCalledWith('tok', true)
  expect(screen.queryByRole('button', { name: 'पाला था' })).toBeNull()
  expect(screen.getByRole('status').textContent).toContain('धन्यवाद')
})

test('an open frost call comes before the morning question', async () => {
  await open({ ...FROST_REPLY, morning: { evening: '2026-12-12', answered: false } })
  expect(screen.getByRole('button', { name: 'कर दिया' })).toBeTruthy()
  expect(screen.queryByText('सुबह खेत में पाला था?')).toBeNull()
})

test('the last seven nights are a strip of dots', async () => {
  await open()
  const week = screen.getByRole('img', { name: /पिछली सात रातें/ })
  expect(week.querySelectorAll('[data-night]').length).toBe(2)
  expect(week.querySelector('[data-night="CALL"]')).toBeTruthy()
})

test('an unknown link says what to do next', async () => {
  renderWith(<Tonight token="nope" />, {
    api: fakeApi({ tonight: vi.fn(async () => { throw new ApiError('not_found') }) }),
  })
  expect(await screen.findByText('अपने सहायक से नया लिंक माँगिए।')).toBeTruthy()
})

test('with no network the page says so and can try again', async () => {
  const tonight = vi.fn<Api['tonight']>(async () => {
    throw new ApiError('offline')
  })
  renderWith(<Tonight token="tok" />, { api: fakeApi({ tonight }) })
  const retry = await screen.findByRole('button', { name: 'फिर कोशिश कीजिए' })
  tonight.mockResolvedValueOnce(FROST_REPLY)
  fireEvent.click(retry)
  await waitFor(() => expect(screen.getByTestId('verdict')).toBeTruthy())
  expect(tonight).toHaveBeenCalledTimes(2)
})

test('the practice page plays the recorded Fatehpur night and sends nothing', async () => {
  const api = fakeApi({ connected: false })
  renderWith(<Tonight token="practice" />, { api })
  const verdict = await screen.findByTestId('verdict')
  expect(within(verdict).getByText('पाला')).toBeTruthy()
  expect(screen.getAllByText(/अभ्यास/).length).toBeGreaterThan(0)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'कर दिया' }))
  })
  expect(screen.getByRole('status').textContent).toContain('पहरा जारी है')
  expect(api.tonight).not.toHaveBeenCalled()
  expect(api.confirm).not.toHaveBeenCalled()
})

test('test_offline_tonight_shows_last_verdict_with_its_date', async () => {
  localStorage.clear()
  const cache = phoneWithCache()
  const first = renderWith(<Tonight token="tok" />, { api: fakeApi({ tonight: vi.fn(async () => FROST_REPLY) }) })
  await screen.findByTestId('verdict')
  await waitFor(() => expect(cache.size).toBe(1)) // the voice note, downloaded while online
  first.unmount()

  // The next evening the phone has no network: the page shows the last verdict it had, dated.
  const offline = fakeApi({ tonight: vi.fn(async () => { throw new ApiError('offline') }) })
  renderWith(<Tonight token="tok" />, { api: offline })
  const verdict = await screen.findByTestId('verdict')
  expect(within(verdict).getByText('पाला')).toBeTruthy()
  const note = screen.getByRole('button', { name: /पिछली ख़बर/ })
  expect(note.textContent).toContain('13 दिस॰')
  fireEvent.click(note)
  expect(play.mock.calls.at(-1)![0]).toMatchObject({ src: 'audio/labels/farmer.offline.old.mp3', lang: 'hi' })

  // Its voice note still plays, from the copy the phone kept.
  await act(async () => {}) // the kept copy is looked up
  fireEvent.click(screen.getByRole('button', { name: 'सुनिए' }))
  expect(play.mock.calls.at(-1)![0]).toEqual({ src: 'blob:kept-voice', text: FROST_REPLY.night!.message!.hi, lang: 'hi' })
  vi.unstubAllGlobals()
})

test('offline with no kept voice note, the phone reads the message aloud', async () => {
  localStorage.clear()
  const first = renderWith(<Tonight token="tok" />, { api: fakeApi({ tonight: vi.fn(async () => FROST_REPLY) }) })
  await screen.findByTestId('verdict')
  first.unmount()
  renderWith(<Tonight token="tok" />, { api: fakeApi({ tonight: vi.fn(async () => { throw new ApiError('offline') }) }) })
  await screen.findByTestId('verdict')
  fireEvent.click(screen.getByRole('button', { name: 'सुनिए' }))
  expect(play.mock.calls.at(-1)![0]).toEqual({ src: undefined, text: FROST_REPLY.night!.message!.hi, lang: 'hi' })
})

test('another field’s saved verdict is never shown offline', async () => {
  localStorage.clear()
  const first = renderWith(<Tonight token="tok" />, { api: fakeApi({ tonight: vi.fn(async () => FROST_REPLY) }) })
  await screen.findByTestId('verdict')
  first.unmount()
  renderWith(<Tonight token="other" />, { api: fakeApi({ tonight: vi.fn(async () => { throw new ApiError('offline') }) }) })
  expect(await screen.findByText('नेटवर्क नहीं मिला। थोड़ी देर बाद यह पन्ना फिर खोलिए।')).toBeTruthy()
  expect(screen.queryByTestId('verdict')).toBeNull()
})

test('once the night is over, last night is not shown as tonight', async () => {
  at('2026-12-14T10:30:00') // the server still answers with last night until noon
  await open()
  expect(screen.getByTestId('verdict').textContent).toContain('4:30')
  expect(screen.queryByRole('button', { name: 'कर दिया' })).toBeNull()
})

test('after the evening watch with no decision the page says there is no news, not 4:30', async () => {
  at('2026-12-13T19:00:00')
  await open({ ...FROST_REPLY, night: null, week: [] })
  const verdict = screen.getByTestId('verdict')
  expect(verdict.textContent).toContain('पता नहीं')
  expect(verdict.textContent).not.toContain('4:30')
})

test('a page left open asks again when the phone comes back to it', async () => {
  const api = await open()
  at('2026-12-14T19:00:00')
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await waitFor(() => expect(api.tonight).toHaveBeenCalledTimes(2))
})

test('a tap the server refuses (the night has moved on) asks for the page again', async () => {
  const api = fakeApi({
    tonight: vi.fn(async () => FROST_REPLY),
    confirm: vi.fn(async () => { throw new ApiError('refused') }),
  })
  await open(FROST_REPLY, api)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'कर दिया' }))
  })
  await waitFor(() => expect(api.tonight).toHaveBeenCalledTimes(2))
})

test('a tap shows at once that it is being sent', async () => {
  const api = fakeApi({ tonight: vi.fn(async () => FROST_REPLY), confirm: vi.fn(() => new Promise<never>(() => {})) })
  await open(FROST_REPLY, api)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'कर दिया' }))
  })
  expect(screen.getByText('भेज रहे हैं…')).toBeTruthy()
})

test('online, the voice note already on the phone plays first', async () => {
  localStorage.clear()
  const cache = phoneWithCache()
  const first = renderWith(<Tonight token="tok" />, { api: fakeApi({ tonight: vi.fn(async () => FROST_REPLY) }) })
  await screen.findByTestId('verdict')
  await waitFor(() => expect(cache.size).toBe(1))
  first.unmount()
  renderWith(<Tonight token="tok" />, { api: fakeApi({ tonight: vi.fn(async () => FROST_REPLY) }) })
  await screen.findByTestId('verdict')
  await act(async () => {}) // the kept copy is looked up
  fireEvent.click(screen.getByRole('button', { name: 'सुनिए' }))
  expect(play.mock.calls.at(-1)![0]).toMatchObject({ src: 'blob:kept-voice' })
  vi.unstubAllGlobals()
})

test('a verdict kept for one night never plays another night\'s voice note', async () => {
  localStorage.clear()
  phoneWithCache()
  const first = renderWith(<Tonight token="tok" />, { api: fakeApi({ tonight: vi.fn(async () => FROST_REPLY) }) })
  await screen.findByTestId('verdict')
  await act(async () => {})
  first.unmount()
  // The next evening the page opens online, but the new voice note does not download.
  at('2026-12-14T19:00:00')
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('the signal dropped') }))
  const next = withNight({ evening: '2026-12-14', audio: 'https://bucket.example/voice/def.mp3' })
  const second = renderWith(<Tonight token="tok" />, { api: fakeApi({ tonight: vi.fn(async () => next) }) })
  await screen.findByTestId('verdict')
  await act(async () => {})
  second.unmount()
  renderWith(<Tonight token="tok" />, { api: fakeApi({ tonight: vi.fn(async () => { throw new ApiError('offline') }) }) })
  await screen.findByTestId('verdict')
  await act(async () => {})
  fireEvent.click(screen.getByRole('button', { name: 'सुनिए' }))
  expect(play.mock.calls.at(-1)![0]).toMatchObject({ src: undefined })
  vi.unstubAllGlobals()
})

test('a state the page does not know is shown as no news, not a blank page', async () => {
  await open(withNight({ state: 'SOMETHING_NEW' as never, message: null }))
  expect(screen.getByTestId('verdict').textContent).toContain('पता नहीं')
})
