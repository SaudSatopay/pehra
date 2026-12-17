/* When a page fails to draw (a piece of the site that did not download on a weak signal, or a
   reply this copy of the page does not understand), it says so, aloud too, and offers to open
   again, instead of leaving a blank screen. */

import { Component } from 'react'
import type { ReactNode } from 'react'
import { useSay } from '../audio/say'
import { useLang } from '../i18n/lang'

export class Boundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  render() {
    return this.state.broken ? <Broken /> : this.props.children
  }
}

function Broken() {
  const { t } = useLang()
  const say = useSay()
  return (
    <div className="page-broken" role="alert">
      <p>{t('page.broken')}</p>
      <div className="page-broken__do">
        <button type="button" className="chalk-button" onClick={() => say('page.broken')}>
          {t('farmer.listen')}
        </button>
        <button type="button" className="chalk-button" onClick={() => window.location.reload()}>
          {t('farmer.retry')}
        </button>
      </div>
    </div>
  )
}
