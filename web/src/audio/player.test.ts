import { expect, test } from 'vitest'
import { earconPlan } from './earcon'
import { createPlayer } from './player'

function fakes(options: { missing?: boolean } = {}) {
  const started: string[] = []
  const paused: string[] = []
  const spoken: string[] = []
  const player = createPlayer({
    makeAudio: (src) => ({
      play: async () => {
        if (options.missing) throw new Error('no such clip')
        started.push(src)
      },
      pause: () => paused.push(src),
      onended: null,
    }),
    speak: (text) => spoken.push(text),
    hush: () => {},
  })
  return { player, started, paused, spoken }
}

test('the player never plays without a tap', async () => {
  const { player, started, spoken } = fakes()
  expect(await player.play({ src: 'call.mp3', text: 'नमस्कार', lang: 'hi' })).toBe(false)
  expect(started).toEqual([])
  expect(spoken).toEqual([])
})

test('after a tap the player plays the clip', async () => {
  const { player, started } = fakes()
  player.arm()
  expect(await player.play({ src: 'call.mp3', text: 'नमस्कार', lang: 'hi' })).toBe(true)
  expect(started).toEqual(['call.mp3'])
})

test('a missing clip falls back to the phone reading the words aloud', async () => {
  const { player, spoken } = fakes({ missing: true })
  player.arm()
  expect(await player.play({ src: 'call.mp3', text: 'नमस्कार', lang: 'hi' })).toBe(true)
  expect(spoken).toEqual(['नमस्कार'])
})

test('starting a clip stops the one before it', async () => {
  const { player, paused } = fakes()
  player.arm()
  await player.play({ src: 'one.mp3', text: 'one', lang: 'en' })
  await player.play({ src: 'two.mp3', text: 'two', lang: 'en' })
  expect(paused).toEqual(['one.mp3'])
})

test('the earcon is two stick taps and then a whistle, and is short', () => {
  const plan = earconPlan()
  expect(plan.map((note) => note.kind)).toEqual(['tap', 'tap', 'whistle'])
  const end = Math.max(...plan.map((note) => note.at + note.length))
  expect(end).toBeLessThan(1.2)
})

test('a second tap while the first clip is still loading leaves one voice playing', async () => {
  // On a slow link a clip takes seconds to start, and a farmer taps again.
  const sounding = new Set<string>()
  const loads: (() => void)[] = []
  const player = createPlayer({
    makeAudio: (src) => ({
      play: () => new Promise<void>((done) => loads.push(() => { sounding.add(src); done() })),
      pause: () => void sounding.delete(src),
      onended: null,
    }),
    speak: () => {},
    hush: () => {},
  })
  player.arm()
  const first = player.play({ src: 'first.mp3', text: 'एक', lang: 'hi' })
  const second = player.play({ src: 'second.mp3', text: 'दो', lang: 'hi' })
  loads.forEach((load) => load())
  await Promise.all([first, second])
  expect([...sounding]).toEqual(['second.mp3'])
})
