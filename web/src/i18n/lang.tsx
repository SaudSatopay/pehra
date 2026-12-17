import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { t as translate } from './strings'
import type { Key, Lang } from './strings'

type LangContext = {
  lang: Lang
  setLang(lang: Lang): void
  t(key: Key, slots?: Record<string, string | number>): string
}

const Context = createContext<LangContext | null>(null)
const STORE = 'pehra.lang'

function firstLang(fallback: Lang): Lang {
  try {
    const saved = localStorage.getItem(STORE)
    if (saved === 'en' || saved === 'hi') return saved
  } catch {
    /* private mode: no storage, use the default */
  }
  return fallback
}

export function LangProvider({ children, initial = 'en' }: { children: ReactNode; initial?: Lang }) {
  const [lang, setLangState] = useState<Lang>(() => firstLang(initial))

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem(STORE, next)
    } catch {
      /* nothing to do: the choice lasts for this visit only */
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const value = useMemo<LangContext>(
    () => ({ lang, setLang, t: (key, slots) => translate(key, lang, slots) }),
    [lang, setLang],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useLang(): LangContext {
  const value = useContext(Context)
  if (!value) throw new Error('useLang needs a LangProvider above it')
  return value
}
