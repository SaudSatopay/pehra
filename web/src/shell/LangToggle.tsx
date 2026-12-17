import { player } from '../audio/player'
import { labelClip } from '../audio/say'
import { useLang } from '../i18n/lang'
import type { Lang } from '../i18n/strings'

/* A language's own name is the same whichever language the page is in. */
const NAMES: Record<Lang, string> = { en: 'English', hi: 'हिंदी' }

/** On a farmer's page (speak), a tap also says the language's name in that language. */
export function LangToggle({ speak = false }: { speak?: boolean }) {
  const { lang, setLang, t } = useLang()
  function choose(code: Lang) {
    setLang(code)
    if (!speak) return
    player.arm()
    void player.play({ src: code === 'hi' ? labelClip('lang.hindi') : undefined, text: NAMES[code], lang: code })
  }
  return (
    <div className="lang-toggle" role="group" aria-label={t('lang.choose')}>
      {(['hi', 'en'] as const).map((code) => (
        <button key={code} type="button" lang={code} aria-pressed={lang === code} onClick={() => choose(code)}>
          {NAMES[code]}
        </button>
      ))}
    </div>
  )
}
