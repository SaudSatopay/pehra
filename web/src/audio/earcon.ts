/* The watchman's sound: two taps of his stick, then a short whistle. Made in the browser, no file. */

import { player } from './player'

export type Note = { kind: 'tap' | 'whistle'; at: number; length: number }

export function earconPlan(): Note[] {
  return [
    { kind: 'tap', at: 0, length: 0.06 },
    { kind: 'tap', at: 0.22, length: 0.06 },
    { kind: 'whistle', at: 0.5, length: 0.32 },
  ]
}

let shared: AudioContext | null = null

/** Plays the earcon and resolves when it has finished. Silent until the page has been tapped. */
export async function earcon(): Promise<void> {
  if (!player.isArmed() || typeof AudioContext === 'undefined') return
  shared ??= new AudioContext()
  const ctx = shared
  if (ctx.state === 'suspended') await ctx.resume()
  const start = ctx.currentTime + 0.02
  let end = start
  for (const note of earconPlan()) {
    const at = start + note.at
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    if (note.kind === 'tap') {
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(950, at)
      osc.frequency.exponentialRampToValueAtTime(320, at + note.length)
      gain.gain.setValueAtTime(0.5, at)
      gain.gain.exponentialRampToValueAtTime(0.001, at + note.length)
    } else {
      osc.type = 'sine'
      osc.frequency.setValueAtTime(1750, at)
      osc.frequency.linearRampToValueAtTime(2350, at + note.length * 0.55)
      osc.frequency.linearRampToValueAtTime(2050, at + note.length)
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.linearRampToValueAtTime(0.22, at + 0.04)
      gain.gain.linearRampToValueAtTime(0.0001, at + note.length)
    }
    osc.connect(gain).connect(ctx.destination)
    osc.start(at)
    osc.stop(at + note.length + 0.02)
    end = Math.max(end, at + note.length)
  }
  await new Promise((resolve) => setTimeout(resolve, (end - ctx.currentTime) * 1000 + 60))
}
