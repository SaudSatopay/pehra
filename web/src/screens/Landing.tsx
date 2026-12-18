import { useEffect, useMemo, useRef } from 'react'
import { Cloth } from '../cloth/Cloth'
import { Lantern } from '../cloth/Lantern'
import { FIRST_NIGHT, PROOF, loadReplay } from '../data/replays'
import type { Replay } from '../data/types'
import { degrees, longDate } from '../i18n/format'
import { useLang } from '../i18n/lang'
import type { Key } from '../i18n/strings'
import { nightGeometry } from '../night/geometry'
import { Threads } from '../night/Threads'
import { Picture } from '../pictures/Mandana'
import type { PictureName } from '../pictures/Mandana'
import { href } from '../router'
import './landing.css'

const CALL_MINUTE = 90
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
    <section className="aws" aria-labelledby="aws-title">
      <h2 id="aws-title">{t('aws.title')}</h2>
      <p className="aws__lead">{t('aws.lead')}</p>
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

/** One knot per frost night: tied solid when the night was called. */
function Marks({ marks, label }: { marks: Mark[]; label: string }) {
  return (
    <div className="marks" role="img" aria-label={label} data-knots>
      {marks.map((mark, i) => (
        <span key={i} data-mark={mark} />
      ))}
    </div>
  )
}

/** One, two or three knots: the step's number for someone who does not read numerals. */
function Count({ n }: { n: number }) {
  return (
    <span className="count" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} />
      ))}
    </span>
  )
}

export function Landing() {
  const { lang, t } = useLang()
  const replay = loadReplay(FIRST_NIGHT) as Replay
  const geo = useMemo(() => nightGeometry(replay), [replay])
  const { headline, tally, first_run: firstRun, memories } = PROOF
  const every = PROOF.every_night
  const everyNightLine = t('score.every', {
    frost: (every.counts.hit ?? 0) + (every.counts.heads_up_frost ?? 0) + (every.counts.miss ?? 0),
    called: every.counts.hit ?? 0, headsup: every.counts.heads_up_frost ?? 0, missed: every.counts.miss ?? 0,
    plain: every.baseline_counts.hit ?? 0,
  })
  const coldest = geo.stationAt?.minutes ?? 14 * 60
  const threshold = replay.decision.threshold ?? 2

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

  return (
    <article className="landing" ref={pageRef}>
      <section className="hero">
        <div className="hero__words">
          <p className="hero__dateline">{t('landing.dateline', { date: longDate(headline.evening, lang) })}</p>
          <h1>
            <span className="hero__forecast">{t('landing.forecast', { forecast: degrees(headline.forecast_min) })}</span>{' '}
            <span className="hero__station">{t('landing.station', { station: degrees(headline.station_min) })}</span>
          </h1>
          <p className="hero__promise">{t('landing.promise')}</p>
          <a className="patch" href={href.night(FIRST_NIGHT)}>
            {t('landing.watch')}
          </a>
        </div>

        <Cloth
          className="hero__cloth"
          intro
          hour={geo.clockAt(coldest)}
          frost={geo.frostAt(coldest)}
          fieldFrost={geo.fieldFrostAt(coldest)}
          lit
          lanternX={geo.x(CALL_MINUTE)}
          skyTop={geo.skyTop}
          fieldTop={geo.fieldTop}
          label={t('landing.cloth')}
        >
          {(shown) => {
            const sewn = Math.min(coldest, Math.max(0, (shown.hour - 16) * 60))
            return (
              <>
                <Threads
                  geo={geo}
                  shown={shown}
                  minutes={sewn}
                  sewnTo={sewn}
                  needle={false}
                  dangerLabel={`${degrees(threshold, 0)}°C`}
                  stationLabel={`${degrees(headline.station_min)}°C`}
                />
                <span
                  className="hero__lantern"
                  style={{ left: `${geo.x(CALL_MINUTE) * 100}%`, top: `${geo.fieldTop * 100}%` }}
                >
                  <Lantern size={54} lit={sewn >= CALL_MINUTE} />
                </span>
              </>
            )
          }}
        </Cloth>
      </section>

      <section className="wall">
        <span className="wall__border wall__border--top" data-unroll aria-hidden="true" />
        <h2>{t('how.title')}</h2>
        <ol className="steps" role="list" aria-label={t('how.title')}>
          {STEPS.map((picture, i) => (
            <li key={picture} data-chalk>
              <Picture name={picture} size={104} framed />
              <div>
                <Count n={i + 1} />
                <h3>{t(`how.${i + 1}.title` as Key)}</h3>
                <p>{t(`how.${i + 1}.body` as Key, { gap: degrees(memories.fatehpur.gap_clear_mean) })}</p>
              </div>
            </li>
          ))}
        </ol>
        <span className="wall__border wall__border--foot" data-unroll aria-hidden="true" />
      </section>

      <section className="score">
        <h2>{t('score.title')}</h2>
        <p className="score__body">
          {t('score.body', { n: tally.nights })} {t('score.frost', { n: tally.frost_nights })}
        </p>

        <div className="score__sum">
        <div className="tally">
          <div className="tally__row">
            <p>
              <span className="tally__who">{t('score.pehra')}</span>
              <strong>{t('score.of', { a: tally.pehra_called, b: tally.frost_nights })}</strong>
            </p>
            <Marks marks={pehraMarks} label={t('score.marks.pehra', { a: tally.pehra_called, b: tally.frost_nights })} />
          </div>
          <div className="tally__row tally__row--plain">
            <p>
              <span className="tally__who">{t('score.plain')}</span>
              <strong>{t('score.of', { a: tally.plain_called, b: tally.frost_nights })}</strong>
            </p>
            <Marks marks={plainMarks} label={t('score.marks.plain', { a: tally.plain_called, b: tally.frost_nights })} />
          </div>
        </div>

        <ul className="facts" role="list" aria-label={t('score.title')}>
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
        </div>
        <p className="score__firstrun">
          {t('fog.score', { first: firstRun.counts.false_alarm ?? 0, fog: firstRun.changed.length })}
        </p>
        <p className="score__firstrun">{everyNightLine}</p>
        <a className="chalk-button" href={href.proof}>
          {t('score.link')}
        </a>
      </section>

      {onAws() && <OnAws />}

      <section className="limits">
        <h2>{t('limits.title')}</h2>
        <ul role="list" aria-label={t('limits.title')}>
          {LIMITS.map((n) => (
            <li key={n}>{t(`limits.${n}` as Key)}</li>
          ))}
        </ul>
      </section>

      <footer className="foot">
        <p>{t('footer.data')}</p>
        <p>{t('footer.simulated')}</p>
      </footer>
    </article>
  )
}
