/* The practice page: the recorded Fatehpur frost night, shown exactly as a farmer's page
   would show it on that evening. It needs no network and sends nothing. */

import type { TonightReply } from '../api'
import { NIGHTS, loadReplay } from './replays'

export { PRACTICE_TOKEN } from './practiceToken'
export const PRACTICE_NIGHT = 'fatehpur-2026-12-13'

export function practiceReply(): TonightReply {
  const replay = loadReplay(PRACTICE_NIGHT)
  if (!replay) throw new Error(`the practice night ${PRACTICE_NIGHT} is missing from the replay data`)
  const { decision, message } = replay
  const week = NIGHTS
    .filter((night) => night.id.startsWith(`${replay.place.id}-`) && night.evening <= replay.evening)
    .sort((a, b) => b.evening.localeCompare(a.evening))
    .slice(0, 7)
    .map((night) => ({ evening: night.evening, state: night.state, answer: null, outcome: null }))
  return {
    role: 'farmer',
    field: { name: replay.farmer.name, name_en: replay.farmer.name_en, crop: replay.crop, label: 'SIMULATED' },
    night: {
      evening: replay.evening,
      state: decision.state,
      label: replay.label,
      learning: decision.learning,
      low: decision.estimate ? Math.round(decision.estimate.mean) : null,
      threshold: decision.threshold,
      advice: replay.advice,
      message: message ? { kind: message.kind, hi: message.hi, en: message.en } : null,
      audio: message?.audio ?? null,
      answer: null,
      outcome: null,
      why: decision.trace,
      decided_at: null,
    },
    week,
    morning: null,
  }
}
