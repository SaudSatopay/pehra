/* What the farmer's page keeps on the phone, so that with no network the last verdict still
   shows, with its date, and its voice note still plays (design 5.8). Only the field whose link
   was opened is kept, on that farmer's own phone. */

import type { TonightReply } from './api'

export type Kept = { reply: TonightReply; saved: string }

const slot = (token: string) => `pehra.tonight.${token}`
const VOICES = 'pehra-voices'
const voiceKey = (token: string) => new URL(`offline/voice/${encodeURIComponent(token)}.mp3`, document.baseURI).href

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

/** Downloads tonight's voice note into the phone's cache. Its link expires; the copy does not. */
export async function keepVoice(token: string, src: string): Promise<void> {
  if (typeof caches === 'undefined') return
  try {
    const response = await fetch(src)
    if (!response.ok) return
    const store = await caches.open(VOICES)
    const type = response.headers.get('content-type') ?? 'audio/mpeg'
    await store.put(voiceKey(token), new Response(await response.blob(), { headers: { 'content-type': type } }))
  } catch {
    /* no copy: offline, the phone reads the message aloud instead */
  }
}

/** A playable address for the kept voice note, or null. */
export async function keptVoice(token: string): Promise<string | null> {
  if (typeof caches === 'undefined') return null
  try {
    const found = await (await caches.open(VOICES)).match(voiceKey(token))
    return found ? URL.createObjectURL(await found.blob()) : null
  } catch {
    return null
  }
}
