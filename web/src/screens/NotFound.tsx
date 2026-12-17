import { useLang } from '../i18n/lang'
import { href } from '../router'

export function NotFound() {
  const { t } = useLang()
  return (
    <section className="missing">
      <h1>{t('missing.title')}</h1>
      <a className="patch" href={href.landing}>
        {t('missing.back')}
      </a>
    </section>
  )
}
