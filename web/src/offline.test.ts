import { afterEach, expect, test, vi } from 'vitest'
import { keepVoice, keptVoice } from './offline'
import { phoneWithCache } from './test/fakeApi'

afterEach(() => vi.unstubAllGlobals())

test('a kept voice note belongs to its own night', async () => {
  phoneWithCache()
  await keepVoice('tok', '2026-12-13', 'https://bucket.example/voice/13.mp3')
  expect(await keptVoice('tok', '2026-12-13')).toBe('blob:kept-voice')
  // A verdict kept for another night must never play this night's warning.
  expect(await keptVoice('tok', '2026-12-14')).toBeNull()
})

test('a newer night\'s voice note replaces the older one', async () => {
  const cache = phoneWithCache()
  await keepVoice('tok', '2026-12-13', 'https://bucket.example/voice/13.mp3')
  await keepVoice('tok', '2026-12-14', 'https://bucket.example/voice/14.mp3')
  expect([...cache.keys()].filter((key) => key.includes('tok'))).toHaveLength(1)
  expect(await keptVoice('tok', '2026-12-13')).toBeNull()
})

test('a voice note already kept is not downloaded again', async () => {
  phoneWithCache()
  await keepVoice('tok', '2026-12-13', 'https://bucket.example/voice/13.mp3?sig=1')
  await keepVoice('tok', '2026-12-13', 'https://bucket.example/voice/13.mp3?sig=2')
  expect(fetch).toHaveBeenCalledTimes(1)
})
