/* What the farmer's page keeps on the phone, so that with no network the last verdict still
   shows, with its date, and its voice note still plays (design 5.8). Only the field whose link
   was opened is kept, on that farmer's own phone. */

import type { TonightReply } from './api'

export type Kept = { reply: TonightReply; saved: string }

const slot = (token: string) => `pehra.tonight.${token}`
const VOICES = 'pehra-voices'
const voicePrefix = (token: string) => new URL(`offline/voice/${encodeURIComponent(token)}/`, document.baseURI).href
// One night's note per link: a verdict kept for one night must never play another night's warning.
const voiceKey = (token: string, evening: string) => `${voicePrefix(token)}${encodeURIComponent(evening)}.mp3`

/** Keeps the latest reply for this link. */
export function keep(token: string, reply: TonightReply, now = new Date()): void {
  try {
    localStorage.setItem(slot(token), JSON.stringify({ reply, saved: now.toISOString() } satisfies Kept))
  } catch {
    /* storage is full or switched off: the page still works online */
  }
}

/** The reply last kept for this link, if any. */
export function kept(token: string): Kept | null {
  try {
    const raw = localStorage.getItem(slot(token))
    return raw ? (JSON.parse(raw) as Kept) : null
  } catch {
    return null
  }
}

/** Downloads a night's voice note into the phone's cache, once, and lets go of older nights'.
    Its link expires; the copy does not. */
export async function keepVoice(token: string, evening: string, src: string): Promise<void> {
  if (typeof caches === 'undefined') return
  try {
    const store = await caches.open(VOICES)
    const key = voiceKey(token, evening)
    if (await store.match(key)) return
    const response = await fetch(src)
    if (!response.ok) return
    const type = response.headers.get('content-type') ?? 'audio/mpeg'
    await store.put(key, new Response(await response.blob(), { headers: { 'content-type': type } }))
    for (const old of await store.keys()) {
      if (old.url.startsWith(voicePrefix(token)) && old.url !== key) await store.delete(old.url)
    }
  } catch {
    /* no copy: offline, the phone reads the message aloud instead */
  }
}

/** A playable address for the voice note kept for this link and night, or null. */
export async function keptVoice(token: string, evening: string): Promise<string | null> {
  if (typeof caches === 'undefined') return null
  try {
    const found = await (await caches.open(VOICES)).match(voiceKey(token, evening))
    return found ? URL.createObjectURL(await found.blob()) : null
  } catch {
    return null
  }
}
