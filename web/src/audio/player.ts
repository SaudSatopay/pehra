/* Sound only ever follows a tap. Until the page has been touched, play() does nothing. */

export type Clip = { src?: string; text: string; lang: 'hi' | 'en' }

type AudioLike = { play(): Promise<void>; pause(): void; onended: (() => void) | null }

export type PlayerDeps = {
  makeAudio(src: string): AudioLike
  speak(text: string, lang: 'hi' | 'en', onEnd: () => void): void
  hush(): void
}

export type Voice = 'recorded' | 'device'

export function createPlayer(deps: PlayerDeps) {
  let armed = false
  let current: AudioLike | null = null
  let turn = 0 // each play takes a turn; a clip that loads after a newer tap stays silent
  const listeners = new Set<(playing: Voice | null) => void>()
  const tell = (playing: Voice | null) => listeners.forEach((listener) => listener(playing))

  function stop() {
    if (current) {
      current.pause()
      current = null
    }
    deps.hush()
    tell(null)
  }

  return {
    /** Call from inside a tap or key press. */
    arm() {
      armed = true
    },
    isArmed: () => armed,
    /** Plays the recorded clip; if it is missing, the device reads the words. False if no tap yet. */
    async play(clip: Clip): Promise<boolean> {
      if (!armed) return false
      stop()
      const mine = ++turn
      if (clip.src) {
        const audio = deps.makeAudio(clip.src)
        current = audio // so that a tap during the load can stop it
        try {
          await audio.play()
          if (mine !== turn) {
            audio.pause() // a newer tap came while this one loaded
            return true
          }
          audio.onended = () => {
            if (current === audio) current = null
            tell(null)
          }
          tell('recorded')
          return true
        } catch {
          /* no recording at that address: fall through to the device voice */
          if (current === audio) current = null
          if (mine !== turn) return true
        }
      }
      deps.speak(clip.text, clip.lang, () => tell(null))
      tell('device')
      return true
    },
    stop,
    subscribe(listener: (playing: Voice | null) => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

const browser: PlayerDeps = {
  makeAudio(src) {
    const element = new Audio(src)
    const audio: AudioLike = {
      play: () => element.play(),
      pause: () => element.pause(),
      onended: null,
    }
    element.addEventListener('ended', () => audio.onended?.())
    return audio
  },
  speak(text, lang, onEnd) {
    if (!('speechSynthesis' in window)) return onEnd()
    const words = new SpeechSynthesisUtterance(text)
    words.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
    words.rate = 0.9
    words.onend = onEnd
    words.onerror = onEnd
    window.speechSynthesis.speak(words)
  },
  hush() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
  },
}

export const player = createPlayer(browser)

/** Arms the shared player on the first touch or key press anywhere on the page. */
export function armOnFirstTouch(target: Window = window) {
  const arm = () => player.arm()
  target.addEventListener('pointerdown', arm, { capture: true, once: true })
  target.addEventListener('keydown', arm, { capture: true, once: true })
}
