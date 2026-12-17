/* The farmer's page, enrolment and the register talk to the deployed API through here.
   With no API address the site still works: the replay, the proof and the practice page
   need none, and every other page says plainly that this copy is not connected. */

import { createContext, useContext } from 'react'
import type { Advice, Crop, Outcome, State, TraceLine } from './data/types'

export type Answer = 'done' | 'cannot'
export type FieldLabel = 'LIVE' | 'SIMULATED'

export type TonightNight = {
  evening: string
  state: State
  label: string | null
  learning: boolean | null
  low: number | null
  threshold: number | null
  advice: Advice[]
  message: { kind: string; hi: string; en: string } | null
  audio: string | null
  answer: Answer | null
  outcome: Outcome | null
  why: TraceLine[]
  decided_at: string | null
}

export type TonightReply = {
  role: 'farmer' | 'neighbour'
  field: { name: string; name_en: string | null; crop: Crop; label: FieldLabel | string }
  night: TonightNight | null
  week: { evening: string; state: State; answer: Answer | null; outcome: Outcome | null }[]
  morning: { evening: string; answered: boolean } | null
}

export type Sown = 'before_dussehra' | 'dussehra_diwali' | 'after_diwali' | 'unknown'

export type EnrolBody = {
  name: string
  name_en: string
  neighbour_name: string
  lat: number
  lon: number
  crop: Crop
  sown: Sown
  low_lying: boolean
}

export type EnrolReply = { id: string; page: string; telegram: string | null; neighbour_telegram: string | null }

export type Group = 'confirmed' | 'no_reply' | 'heads_up' | 'quiet' | 'no_data'

export type RegisterRow = {
  id: string
  name: string
  name_en: string
  crop: Crop
  label: string
  state: State | null
  probability: number | null
  low: number | null
  learning: boolean | null
  linked: boolean
  neighbour_linked: boolean
  delivery: 'telegram' | 'page_only' | 'failed' | 'none' | 'pending' | null
  answer: Answer | null
  reminded: boolean
  neighbour_told: boolean
  needs_helper: boolean
  outcome: Outcome | null
  why: TraceLine[]
  page: string | null
}

export type Board = {
  nights: number
  calls: number
  heads_up: number
  sent: number
  opened: number
  confirmed: number
  neighbour_told: number
  outcomes: Partial<Record<Outcome, number>>
}

export type PracticeRun = {
  started_at: string
  night: string
  state: State
  delivery: string | null
  answer: Answer | null
  neighbour_told: boolean
  closed: boolean
}

export type RegisterReply = {
  evening: string
  groups: Record<Group, RegisterRow[]>
  scoreboard: Record<string, Board>
  practice?: PracticeRun[]
}

export type Reason = 'not_connected' | 'not_found' | 'no_key' | 'refused' | 'offline'

export class ApiError extends Error {
  readonly reason: Reason
  constructor(reason: Reason) {
    super(reason)
    this.reason = reason
  }
}

export type Api = {
  connected: boolean
  tonight(token: string): Promise<TonightReply>
  confirm(token: string, answer: Answer): Promise<{ answer: Answer; already: boolean }>
  morning(token: string, frost: boolean): Promise<{ outcome: Outcome; already: boolean }>
  enrol(key: string, body: EnrolBody): Promise<EnrolReply>
  register(key: string | null, evening?: string): Promise<RegisterReply>
}

const FAILURES: Record<number, Reason> = { 401: 'no_key', 404: 'not_found', 400: 'refused', 409: 'refused' }

/** How long a request may take before the page treats the phone as offline and shows what it
    kept. A 2G link that stalls would otherwise leave the farmer looking at "opening…". */
const PATIENCE_MS = 12_000

export function httpApi(base: string, fetcher: typeof fetch = (...args) => fetch(...args),
  patienceMs = PATIENCE_MS): Api {
  const root = base.replace(/\/+$/, '')

  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, key?: string): Promise<T> {
    if (!root) throw new ApiError('not_connected')
    const headers: Record<string, string> = {}
    if (body !== undefined) headers['content-type'] = 'application/json'
    if (key) headers['x-pehra-helper'] = key
    let response: Response
    try {
      response = await fetcher(`${root}${path}`, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(patienceMs),
      })
      if (!response.ok) throw new ApiError(FAILURES[response.status] ?? 'offline')
      return (await response.json()) as T
    } catch (error) {
      throw error instanceof ApiError ? error : new ApiError('offline')
    }
  }

  const page = (token: string) => `/tonight/${encodeURIComponent(token)}`
  return {
    connected: Boolean(root),
    tonight: (token) => call('GET', page(token)),
    confirm: (token, answer) => call('POST', `${page(token)}/confirm`, { answer }),
    morning: (token, frost) => call('POST', `${page(token)}/morning`, { frost }),
    enrol: (key, body) => call('POST', '/fields', body, key),
    register: (key, evening) =>
      key
        ? call('GET', `/register${evening ? `?evening=${encodeURIComponent(evening)}` : ''}`, undefined, key)
        : call('GET', `/register/public${evening ? `?evening=${encodeURIComponent(evening)}` : ''}`),
  }
}

export const ApiContext = createContext<Api>(httpApi(import.meta.env.VITE_PEHRA_API ?? ''))

export function useApi(): Api {
  return useContext(ApiContext)
}
