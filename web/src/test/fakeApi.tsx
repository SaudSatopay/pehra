import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { vi } from 'vitest'
import { ApiContext } from '../api'
import type { Api, RegisterReply, TonightReply } from '../api'
import { LangProvider } from '../i18n/lang'
import type { Lang } from '../i18n/strings'

/** An API double: every call is a spy, and each answers the way the real one does. */
export function fakeApi(over: Partial<Api> = {}) {
  return {
    connected: true,
    tonight: vi.fn<Api['tonight']>(async () => {
      throw new Error('no tonight reply set')
    }),
    confirm: vi.fn<Api['confirm']>(async (_token, answer) => ({ answer, already: false })),
    morning: vi.fn<Api['morning']>(async () => ({ outcome: 'hit', already: false })),
    enrol: vi.fn<Api['enrol']>(async () => ({
      id: 'f1', page: 'https://pehra.example/#/tonight/abc', telegram: 'https://t.me/PehraBot?start=abc',
      neighbour_telegram: 'https://t.me/PehraBot?start=xyz',
    })),
    register: vi.fn<Api['register']>(async () => {
      throw new Error('no register reply set')
    }),
    ...over,
  }
}

export function renderWith(ui: ReactNode, { api = fakeApi(), lang = 'hi' as Lang } = {}) {
  return render(
    <LangProvider initial={lang}>
      <ApiContext value={api}>{ui}</ApiContext>
    </LangProvider>,
  )
}

export const FROST_REPLY: TonightReply = {
  role: 'farmer',
  field: { name: 'रामलाल', name_en: 'Ramlal', crop: 'vegetable', label: 'SIMULATED' },
  night: {
    evening: '2026-12-13', state: 'CALL', label: 'SIMULATED', learning: false, low: 1, threshold: 2,
    advice: ['water_evening', 'cover_nursery'],
    message: { kind: 'call', hi: 'नमस्कार रामलाल जी। पहरा की तरफ़ से।', en: 'Hello Ramlal ji. This is Pehra.' },
    audio: 'https://bucket.example/voice/abc.mp3', answer: null, outcome: null,
    why: [{ rule: 'forecast', en: 'The forecast low is 7.9°C.', hi: 'अनुमान का सबसे कम पारा 7.9°C है।' }],
    decided_at: '2026-12-13T16:30:05+05:30',
  },
  week: [
    { evening: '2026-12-13', state: 'CALL', answer: null, outcome: null },
    { evening: '2026-12-12', state: 'QUIET', answer: null, outcome: 'correct_quiet' },
  ],
  morning: null,
}

export function withNight(changes: Partial<NonNullable<TonightReply['night']>>): TonightReply {
  return { ...FROST_REPLY, night: { ...FROST_REPLY.night!, ...changes } }
}

export const REGISTER_REPLY: RegisterReply = {
  evening: '2026-12-13',
  groups: {
    confirmed: [],
    no_reply: [{
      id: 'seed-fatehpur', name: 'रामलाल', name_en: 'Ramlal', crop: 'vegetable', label: 'SIMULATED',
      state: 'CALL', probability: 0.616, low: 1, learning: false, linked: false, neighbour_linked: false,
      delivery: 'page_only', answer: null, reminded: true, neighbour_told: false, needs_helper: true,
      outcome: null, page: 'https://pehra.example/#/tonight/seed-fatehpur',
      why: [
        { rule: 'forecast', en: 'The forecast low is 7.9°C.', hi: 'अनुमान का सबसे कम पारा 7.9°C है।' },
        { rule: 'band', en: 'Chance 0.62 is above 0.50: call.', hi: 'डर 0.62 है, 0.50 से ऊपर: ख़बर।' },
      ],
    }],
    heads_up: [],
    quiet: [{
      id: 'seed-jalandhar', name: 'गुरमीत', name_en: 'Gurmeet', crop: 'potato', label: 'SIMULATED',
      state: 'QUIET', probability: 0.04, low: 6, learning: true, linked: true, neighbour_linked: true,
      delivery: 'none', answer: null, reminded: false, neighbour_told: false, needs_helper: false,
      outcome: null, page: null, why: [{ rule: 'band', en: 'Chance 0.04: quiet.', hi: 'डर 0.04: शांत।' }],
    }],
    no_data: [],
  },
  scoreboard: {
    SIMULATED: { nights: 9, calls: 2, heads_up: 1, sent: 1, opened: 2, confirmed: 1, neighbour_told: 1, outcomes: { hit: 1 } },
  },
}

/** A phone's cache and downloads for the offline tests: fetch returns a voice note, the Cache
    API keeps it, and a kept note plays from 'blob:kept-voice'. Undo with vi.unstubAllGlobals(). */
export function phoneWithCache() {
  const store = new Map<string, Response>()
  vi.stubGlobal('caches', {
    open: async () => ({
      put: async (key: string, response: Response) => void store.set(key, response),
      match: async (key: string) => store.get(key)?.clone(),
      delete: async (key: string) => store.delete(key),
      keys: async () => [...store.keys()].map((url) => new Request(url)),
    }),
  })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('ID3', { headers: { 'content-type': 'audio/mpeg' } })))
  Object.defineProperty(URL, 'createObjectURL', { value: () => 'blob:kept-voice', configurable: true })
  Object.defineProperty(URL, 'revokeObjectURL', { value: () => undefined, configurable: true })
  return store
}
