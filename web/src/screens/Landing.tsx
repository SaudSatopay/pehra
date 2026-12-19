import { useEffect, useRef } from 'react'
import { FIRST_NIGHT, PROOF, loadReplay } from '../data/replays'
import type { Replay } from '../data/types'
import { Film } from '../film/Film'
import { degrees, longDate } from '../i18n/format'
import { useLang } from '../i18n/lang'
import type { Key } from '../i18n/strings'
import { Picture } from '../pictures/Mandana'
import type { PictureName } from '../pictures/Mandana'
import { href } from '../router'
import './landing.css'

const FROST = ['hit', 'miss', 'heads_up_frost']
const STEPS: PictureName[] = ['sky', 'tally', 'speaker']
const LIMITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

/* The night's hours and the AWS services at work in each (infra/lib/pehra-stack.ts).
   Product names, the same in both languages. */
const ON_AWS: { hour: 1 | 2 | 3 | 4; services: string[] }[] = [
  { hour: 1, services: ['Amazon EventBridge Scheduler', 'AWS Lambda', 'Amazon S3', 'Amazon DynamoDB'] },
  { hour: 2, services: ['AWS Step Functions', 'Amazon Polly'] },
  { hour: 3, services: ['AWS Step Functions', 'Amazon API Gateway'] },
  { hour: 4, services: ['Amazon EventBridge Scheduler', 'AWS Lambda', 'Amazon DynamoDB'] },
]
const BUILT_WITH = ['AWS CDK', 'AWS Amplify Hosting', 'AWS Secrets Manager', 'Amazon CloudWatch', 'AWS X-Ray']

/** Only a site built against the deployed stack's API says the watch runs on AWS. */
function onAws(): boolean {
  return (import.meta.env.VITE_PEHRA_API ?? '').startsWith('https://')
}

function Services({ names, label }: { names: string[]; label: string }) {
  return (
    <ul className="watch__aws" role="list" aria-label={label}>
      {names.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  )
}

function OnAws() {
  const { t } = useLang()
  return (
    <section className="aws band" aria-labelledby="aws-title">
      <div className="band__head">
        <h2 id="aws-title">{t('aws.title')}</h2>
        <p className="band__lead">{t('aws.lead')}</p>
      </div>
      <ol className="watch" role="list">
        {ON_AWS.map(({ hour, services }) => {
          const when = t(`aws.${hour}.when` as Key)
          return (
            <li key={hour}>
              <p className="watch__when">{when}</p>
              <p className="watch__what">{t(`aws.${hour}.what` as Key)}</p>
              <Services names={services} label={t('aws.services', { when })} />
            </li>
          )
        })}
      </ol>
      <p className="aws__code">{t('aws.code')}</p>
      <Services names={BUILT_WITH} label={t('aws.code')} />
    </section>
  )
}

type Mark = 'called' | 'heads-up' | 'missed'

/** One mark per frost night: filled where the night was called, half where only a heads-up
    went out, an empty ring where nothing did. */
function Marks({ marks, label }: { marks: Mark[]; label: string }) {
  return (
    <div className="marks" role="img" aria-label={label} data-marks>
      {marks.map((mark, i) => (
        <span key={i} data-mark={mark} />
      ))}
    </div>
  )
}

/** The printed border at the end of the night's cloth: a keri and a dot, again and again,
    indigo printed on indigo, between two fine lines. Used once. */
function Selvedge() {
  return (
    <svg className="selvedge" aria-hidden="true" focusable="false" preserveAspectRatio="none">
      <defs>
        <pattern id="selvedge-block" width="44" height="30" patternUnits="userSpaceOnUse">
          <path d="M14.2 7.5c5 .6 6.8 7.8 3.9 12.3-2.4 3.9-9.9 4.1-11.3-.8-1.5-4.7 3-7.6 6.4-7.2 2.1.2 2.3-2.6 1-4.3z" />
          <circle cx="13" cy="16.2" r="1.3" className="selvedge__eye" />
          <circle cx="33" cy="9.5" r="1.1" />
          <circle cx="33" cy="15" r="1.6" />
          <circle cx="33" cy="20.5" r="1.1" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="100%" height="1" className="selvedge__line" />
      <rect x="0" y="3" width="100%" height="30" fill="url(#selvedge-block)" />
      <rect x="0" y="35" width="100%" height="1" className="selvedge__line" />
    </svg>
  )
}

export function Landing() {
  const { lang, t } = useLang()
  const replay = loadReplay(FIRST_NIGHT) as Replay
  const { headline, tally, first_run: firstRun, memories } = PROOF
  const every = PROOF.every_night
  const everyNightLine = t('score.every', {
    frost: (every.counts.hit ?? 0) + (every.counts.heads_up_frost ?? 0) + (every.counts.miss ?? 0),
    called: every.counts.hit ?? 0, headsup: every.counts.heads_up_frost ?? 0, missed: every.counts.miss ?? 0,
    plain: every.baseline_counts.hit ?? 0,
  })

  const frostNights = PROOF.reported_nights.nights.filter((night) => FROST.includes(night.outcome))
  const pehraMarks = frostNights.map<Mark>((night) =>
    night.outcome === 'hit' ? 'called' : night.outcome === 'heads_up_frost' ? 'heads-up' : 'missed')
  const plainMarks = frostNights.map<Mark>((night) => (night.baseline_outcome === 'hit' ? 'called' : 'missed'))

  const pageRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const page = pageRef.current
    if (!page) return
    let undo: (() => void) | undefined
    let gone = false
    import('../motion/craft')
      .then(({ craft }) => craft(page))
      .then((stop) => (gone ? stop() : (undo = stop)))
      .catch(() => {})
    return () => {
      gone = true
      undo?.()
    }
  }, [])

  const opening = (
    <div className="opening">
      <p className="opening__dateline">{t('landing.dateline', { date: longDate(headline.evening, lang) })}</p>
      <h1 id="film-title" className="opening__title" data-split>
        <span className="opening__forecast">{t('landing.forecast', { forecast: degrees(headline.forecast_min) })}</span>{' '}
        <span className="opening__station">{t('landing.station', { station: degrees(headline.station_min) })}</span>
      </h1>
      <p className="opening__promise">{t('landing.promise')}</p>
      <a className="patch" href={href.night(FIRST_NIGHT)}>
        {t('landing.watch')}
      </a>
    </div>
  )

  return (
    <article className="landing" ref={pageRef}>
      <Film replay={replay} hero={opening} />

      <Selvedge />

      <section className="how band" aria-labelledby="how-title">
        <div className="band__head">
          <h2 id="how-title">{t('how.title')}</h2>
        </div>
        <ol className="steps" role="list" aria-label={t('how.title')}>
          {STEPS.map((picture, i) => (
            <li key={picture} data-chalk>
              <Picture name={picture} size={56} className="steps__picture" />
              <h3>{t(`how.${i + 1}.title` as Key)}</h3>
              <p>{t(`how.${i + 1}.body` as Key, { gap: degrees(memories.fatehpur.gap_clear_mean) })}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="score band" aria-labelledby="score-title">
        <div className="band__head">
          <h2 id="score-title">{t('score.title')}</h2>
          <p className="band__lead">
            {t('score.body', { n: tally.nights })} {t('score.frost', { n: tally.frost_nights })}
          </p>
        </div>

        <div className="score__sum">
          <div className="tally">
            <div className="tally__row">
              <p className="tally__who">{t('score.pehra')}</p>
              <p className="tally__figure figures">{t('score.of', { a: tally.pehra_called, b: tally.frost_nights })}</p>
              <Marks marks={pehraMarks} label={t('score.marks.pehra', { a: tally.pehra_called, b: tally.frost_nights })} />
            </div>
            <div className="tally__row tally__row--plain">
              <p className="tally__who">{t('score.plain')}</p>
              <p className="tally__figure figures">{t('score.of', { a: tally.plain_called, b: tally.frost_nights })}</p>
              <Marks marks={plainMarks} label={t('score.marks.plain', { a: tally.plain_called, b: tally.frost_nights })} />
            </div>
          </div>

          <ul className="facts figures" role="list" aria-label={t('score.title')}>
            <li>
              <span>{t('score.headsup')}</span>
              <strong>{tally.pehra_heads_up}</strong>
            </li>
            <li>
              <span>{t('score.missed')}</span>
              <strong>{tally.pehra_missed}</strong>
            </li>
            <li>
              <span>{t('score.false', { n: tally.clear_nights })}</span>
              <strong>{tally.false_alarms}</strong>
            </li>
          </ul>

          <div className="score__notes">
            <p>{t('fog.score', { first: firstRun.counts.false_alarm ?? 0, fog: firstRun.changed.length })}</p>
            <p>{everyNightLine}</p>
            <a className="quiet-link" href={href.proof}>
              {t('score.link')}
            </a>
          </div>
        </div>
      </section>

      {onAws() && <OnAws />}

      <section className="limits band" aria-labelledby="limits-title">
        <div className="band__head">
          <h2 id="limits-title">{t('limits.title')}</h2>
        </div>
        <ul role="list" aria-label={t('limits.title')}>
          {LIMITS.map((n) => (
            <li key={n}>{t(`limits.${n}` as Key)}</li>
          ))}
        </ul>
      </section>

      <footer className="foot">
        <p className="foot__name">
          <span>{t('brand.name')}</span> <span className="foot__gloss">{t('brand.gloss')}</span>
        </p>
        <div>
          <p>{t('footer.data')}</p>
          <p>{t('footer.simulated')}</p>
        </div>
      </footer>
    </article>
  )
}
