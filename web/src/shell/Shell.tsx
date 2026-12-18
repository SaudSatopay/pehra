import type { ReactNode } from 'react'
import { Lantern } from '../cloth/Lantern'
import { useLang } from '../i18n/lang'
import { href } from '../router'
import { LangToggle } from './LangToggle'
import './shell.css'

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useLang()
  return (
    <>
      <a className="skip" href="#page">
        {t('nav.skip')}
      </a>
      <header className="masthead">
        <a className="masthead__brand" href={href.landing} aria-label={t('nav.home')}>
          <Lantern size={34} lit />
          <span className="masthead__name">{t('brand.name')}</span>
        </a>
        <nav className="masthead__nav">
          <a href={href.night()}>{t('nav.nights')}</a>
          <a href={href.proof}>{t('nav.proof')}</a>
          <a href={href.register()}>{t('nav.register')}</a>
        </nav>
        <LangToggle />
      </header>
      <main id="page" className="printed" tabIndex={-1}>
        {children}
      </main>
    </>
  )
}
