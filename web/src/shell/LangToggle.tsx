import { useLang } from '../i18n/lang'
import type { Lang } from '../i18n/strings'

/* A language's own name is the same whichever language the page is in. */
const NAMES: Record<Lang, string> = { en: 'English', hi: 'हिंदी' }

export function LangToggle() {
  const { lang, setLang, t } = useLang()
  return (
    <div className="lang-toggle" role="group" aria-label={t('lang.choose')}>
      {(['hi', 'en'] as const).map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={lang === code}
          onClick={() => setLang(code)}
        >
          {NAMES[code]}
        </button>
      ))}
    </div>
  )
}
