import { useCallback } from 'react'
import { useLang } from '../i18n/lang'
import type { Key } from '../i18n/strings'
import { player } from './player'

/** Where a label's pre-made Hindi clip lives. Labels with blanks to fill have none. */
export function labelClip(key: Key): string {
  return `audio/labels/${key}.mp3`
}

/** Speaks a label after a tap: the recorded Hindi clip, or the phone's own voice. */
export function useSay() {
  const { lang, t } = useLang()
  return useCallback(
    (key: Key, slots?: Record<string, string | number>) => {
      player.arm()
      void player.play({ src: lang === 'hi' && !slots ? labelClip(key) : undefined, text: t(key, slots), lang })
    },
    [lang, t],
  )
}
