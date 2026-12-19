import type { ReactNode } from 'react'
import { useLang } from '../i18n/lang'
import { t as translate } from '../i18n/strings'
import { href, useRoute } from '../router'
import { LangToggle } from './LangToggle'
import './shell.css'

export function Shell({ children }: { children: ReactNode }) {
  const { lang, t } = useLang()
  const route = useRoute()
  const other = lang === 'hi' ? 'en' : 'hi'
  const here = (name: string) => (route.name === name ? 'page' : undefined)
  return (
    <>
      <a className="skip" href="#page">
        {t('nav.skip')}
      </a>
      <header className="masthead site">
        {/* The name in both scripts: the one being read first, the other beside it. */}
        <a className="masthead__brand" href={href.landing} aria-label={t('nav.home')}>
          <span className="masthead__name">{t('brand.name')}</span>
          <span className="masthead__other" lang={other} aria-hidden="true">
            {translate('brand.name', other)}
          </span>
        </a>
        <nav className="masthead__nav" aria-label={t('nav.label')}>
          <a href={href.night()} aria-current={here('night')}>{t('nav.nights')}</a>
          <a href={href.proof} aria-current={here('proof')}>{t('nav.proof')}</a>
          <a href={href.register()} aria-current={here('register')}>{t('nav.register')}</a>
        </nav>
        <LangToggle />
      </header>
      <main id="page" className="site woven" tabIndex={-1}>
        {children}
      </main>
    </>
  )
}
