import { useEffect, useMemo, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { earcon } from '../audio/earcon'
import { player } from '../audio/player'
import type { Voice } from '../audio/player'
import { FIRST_NIGHT, NIGHTS, loadReplay } from '../data/replays'
import type { Outcome, Replay } from '../data/types'
import { clock, degrees, hourLabel, longDate } from '../i18n/format'
import { useLang } from '../i18n/lang'
import { Instrument } from '../film/Instrument'
import type { Rect } from '../film/labels'
import type { NightScale } from '../film/scale'
import { MINUTES, nightGeometry } from '../night/geometry'
import { Picture } from '../pictures/Mandana'
import type { PictureName } from '../pictures/Mandana'
import { href } from '../router'
import { NotFound } from './NotFound'
import './night.css'

const CALL_MINUTE = 90 // 5:30 PM
const DAWN_MINUTE = 15 * 60 // 7 AM
const STEP = 5
const PLAY_MS = 18000 // one night, start to finish

const TONE: Record<Outcome, 'good' | 'bad' | 'plain'> = {
  hit: 'good',
  correct_quiet: 'good',
  miss: 'bad',
  false_alarm: 'bad',
  heads_up_frost: 'bad',
  heads_up_clear: 'plain',
  unknown: 'plain',
  not_scored: 'plain',
}

const ADVICE_PICTURE: Record<string, PictureName> = {
  water_evening: 'water',
  cover_nursery: 'cover',
  no_hoeing: 'hoe',
}

/** The room the dawn stamp takes at the picture's top left (.stamp in night.css), which the
    lines' names keep clear of. */
function stampRoom({ box }: NightScale): Rect[] {
  const left = Math.min(56, Math.max(16, box.width * 0.045))
  return [{ x: left, y: 0, w: Math.min(256, box.width * 0.62), h: 84 }]
}

export function OneNight({ id }: { id: string | null }) {
  const replay = loadReplay(id ?? FIRST_NIGHT)
  if (!replay) return <NotFound />
  return <Night key={replay.id} replay={replay} />
}

function Night({ replay }: { replay: Replay }) {
  const { lang, t } = useLang()
  const geo = useMemo(() => nightGeometry(replay), [replay])
  const [minutes, setMinutes] = useState(CALL_MINUTE)
  const [playing, setPlaying] = useState(false)
  const [voice, setVoice] = useState<Voice | null>(null)
  const [heard, setHeard] = useState(false)
  const running = playing && minutes < MINUTES

  useEffect(() => player.subscribe(setVoice), [])
  useEffect(() => () => player.stop(), [])

  useEffect(() => {
    if (!running) return
    let handle = 0
    let last = 0
    const step = (now: number) => {
      const passed = last ? now - last : 0
      last = now
      setMinutes((was) => Math.min(MINUTES, was + (passed / PLAY_MS) * MINUTES))
      handle = requestAnimationFrame(step)
    }
    handle = requestAnimationFrame(step)
    return () => cancelAnimationFrame(handle)
  }, [running])

  const { decision, message, station } = replay
  const speaks = message !== null
  const threshold = decision.threshold ?? 2
  const now = geo.at(minutes)
  const reference = now.forecast ?? now.analysis
  const time = clock(geo.timeAt(minutes), lang)
  const date = longDate(replay.evening, lang)
  const place = lang === 'hi' ? replay.place.name_hi : replay.place.name_en
  const crop = t(`crop.${replay.crop}`)
  const farmer = lang === 'hi' ? replay.farmer.name : replay.farmer.name_en
  const dawn = minutes >= DAWN_MINUTE
  const lit = decision.state === 'CALL' && minutes >= CALL_MINUTE

  const spoken = t(now.forecast === null ? 'scrub.value.hindsight' : 'scrub.value', {
    time,
    forecast: reference === null ? '' : degrees(reference),
    analysis: reference === null ? '' : degrees(reference),
    estimate: now.estimate === null ? '' : degrees(now.estimate),
  })

  function moveTo(next: number) {
    setPlaying(false)
    setMinutes(Math.min(MINUTES, Math.max(0, next)))
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>) {
    const jump: Record<string, number> = {
      Home: 0,
      End: MINUTES,
      PageUp: Math.round(minutes / STEP) * STEP + 60,
      PageDown: Math.round(minutes / STEP) * STEP - 60,
    }
    if (event.key in jump) {
      event.preventDefault()
      moveTo(jump[event.key])
    }
  }

  function togglePlay() {
    if (running) return setPlaying(false)
    if (minutes >= MINUTES - 1) setMinutes(0)
    setPlaying(true)
  }

  async function hearCall() {
    if (!message) return
    if (voice) return player.stop()
    moveTo(CALL_MINUTE)
    setHeard(true)
    await earcon()
    await player.play({ src: `${import.meta.env.BASE_URL}${message.audio}`, text: message.hi, lang: 'hi' })
  }

  const knows =
    replay.knowledge.nights === 0
      ? t('knows.none')
      : replay.knowledge.nights === 1
        ? t('knows.one')
        : t('knows.nights', { n: replay.knowledge.nights })

  return (
    <article className="night">
      <div className="night__stage">
        <header className="night__head">
          <h1>{place}</h1>
          <p className="night__date">
            <span>{t('night.of', { date })}</span>
            <span className="tag" title={t(`label.${replay.label}.note`)}>
              {t(`label.${replay.label}`)}
            </span>
          </p>
        </header>

        <Instrument
          className="night__picture"
          replay={replay}
          minutes={minutes}
          label={t('night.cloth', { date, place })}
          dangerLabel={t('series.danger', { crop, t: degrees(threshold, 0) })}
          dangerAfter={speaks ? CALL_MINUTE : undefined}
          keepClear={stampRoom}
          names={{
            forecast: t(replay.label === 'HINDSIGHT' ? 'series.analysis' : 'series.forecast'),
            estimate: t('readout.estimate'),
          }}
        >
          {(scale) => (
            <>
              {speaks && (
                <button
                  type="button"
                  className="night__call"
                  data-lit={lit ? 'true' : 'false'}
                  style={{
                    left: `${(scale.x(CALL_MINUTE) / scale.box.width) * 100}%`,
                    top: `${(scale.box.danger / scale.box.height) * 100}%`,
                  }}
                  aria-label={t('call.at')}
                  onClick={hearCall}
                >
                  <Picture name="speaker" size={20} />
                </button>
              )}
              {dawn && (
                <p className={`stamp stamp--${TONE[replay.outcome]}`}>
                  <strong>{t(`outcome.${replay.outcome}`)}</strong>
                  {station && <span>{t('stamp.reading', { t: degrees(station.value) })}</span>}
                </p>
              )}
            </>
          )}
        </Instrument>

        <div className="night__controls">
          <dl className="readout" role="group" aria-label={t('scrub.label')}>
            <div>
              <dt>{t('readout.time')}</dt>
              <dd>
                <span className="readout__value">{time}</span>
              </dd>
            </div>
            <div className="readout__forecast">
              <dt>{t(now.forecast === null ? 'series.analysis' : 'series.forecast')}</dt>
              <dd>
                <span className="readout__value">{reference === null ? t('series.none') : `${degrees(reference)}°C`}</span>
              </dd>
            </div>
            <div className="readout__estimate">
              <dt>{t('readout.estimate')}</dt>
              <dd>
                <span className="readout__value">{now.estimate === null ? t('series.none') : `${degrees(now.estimate)}°C`}</span>
                {now.low !== null && now.high !== null && (
                  <small>{t('readout.range', { low: degrees(now.low), high: degrees(now.high) })}</small>
                )}
              </dd>
            </div>
          </dl>

          <div className="scrub">
            <input
              className="scrub__range"
              type="range"
              min={0}
              max={MINUTES}
              step={STEP}
              value={Math.round(minutes / STEP) * STEP}
              aria-label={t('scrub.label')}
              aria-valuetext={spoken}
              onChange={(event) => moveTo(Number(event.target.value))}
              onKeyDown={onKey}
            />
            <div className="scrub__marks" aria-hidden="true">
              <span style={{ left: '0%' }}>{hourLabel(geo.timeAt(0), lang)}</span>
              <span style={{ left: `${((8 * 60) / MINUTES) * 100}%` }}>{t('scrub.midnight')}</span>
              <span style={{ left: '100%' }}>{hourLabel(geo.timeAt(MINUTES), lang)}</span>
            </div>
          </div>

          <div className="night__buttons">
            <button type="button" className={speaks ? 'chalk-button' : 'patch'} aria-pressed={running} onClick={togglePlay}>
              {t(running ? 'play.pause' : 'play.night')}
            </button>
            {speaks && (
              <button type="button" className="patch" onClick={hearCall}>
                <Picture name="speaker" size={30} className="patch__picture" />
                {t(voice ? 'call.stop' : 'call.hear')}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="night__notes">
        {heard && message && (
          <section className="caption" aria-live="polite">
            <h2>{t('call.to', { name: farmer })}</h2>
            <p lang="hi">{message.hi}</p>
            {lang === 'en' && <p className="caption__gloss">{message.en}</p>}
            {voice === 'device' && <p className="caption__note">{t('call.device')}</p>}
          </section>
        )}

        <section className="night__story">
          <p className="night__lede">{replay.story[lang]}</p>
          <p className="night__farmer">
            <span>{t('night.farmer', { name: farmer, crop })}</span>
            <span className="tag">{t('label.SIMULATED')}</span>
          </p>
          {!speaks && <p>{t('call.none')}</p>}
        </section>

        <ul className="legend">
          <li>
            <svg viewBox="0 0 34 8" aria-hidden="true" className="legend__stitch legend__stitch--forecast">
              <path d="M2 4h30" />
            </svg>
            {t(replay.label === 'HINDSIGHT' ? 'series.analysis' : 'series.forecast')}
          </li>
          <li>
            <svg viewBox="0 0 34 8" aria-hidden="true" className="legend__stitch legend__stitch--estimate">
              <path d="M2 4h30" />
            </svg>
            {t('series.estimate')}
          </li>
          <li>
            <svg viewBox="0 0 34 16" aria-hidden="true" className="legend__knot">
              <circle cx="17" cy="8" r="6" />
            </svg>
            {t('series.station')}
          </li>
          <li>
            <svg viewBox="0 0 34 16" aria-hidden="true" className="legend__field">
              <path d="M0 5h34v11H0z" />
              <path d="M0 5h34" />
            </svg>
            {t('series.danger', { crop, t: degrees(threshold, 0) })}
          </li>
        </ul>

        <section>
          <h2>{t('state.title')}</h2>
          <p className={`verdict verdict--${decision.state}`}>{t(`state.${decision.state}`)}</p>
          {decision.probability !== null && (
            <p>{t('state.chance', { p: Math.round(decision.probability * 10) })}</p>
          )}
          <p>
            {knows} {t('knows.until', { date: longDate(replay.knowledge.until, lang) })}
          </p>
        </section>

        <section>
          <h2>{t('why.title')}</h2>
          <ol className="why">
            {decision.trace.map((line) => (
              <li key={line.rule}>{line[lang]}</li>
            ))}
          </ol>
        </section>

        <section>
          <h2>{t('outcome.title')}</h2>
          <p className={`dawn dawn--${TONE[replay.outcome]}`}>{t(`outcome.${replay.outcome}`)}</p>
          {station && (
            <p>
              <a href={station.source_url} rel="noreferrer">
                {t('outcome.reading', { t: degrees(station.value) })}
              </a>
            </p>
          )}
          {station?.others.map((other) => (
            <p key={other.series}>
              <a href={other.source_url} rel="noreferrer">
                {t('thermo.other', { t: degrees(other.value) })}
              </a>
            </p>
          ))}
          {replay.plain_forecast_rule && <p>{t(`plain.${replay.plain_forecast_rule}`)}</p>}
          {replay.first_run && (
            <p className="night__firstrun">{t('fog.first_run', { t: degrees(replay.first_run.estimate_mean) })}</p>
          )}
        </section>

        {replay.advice.length > 0 && (
          <section>
            <h2>{t('advice.title')}</h2>
            <ul className="advice">
              {replay.advice.map((action) => (
                <li key={action}>
                  <Picture name={ADVICE_PICTURE[action]} size={44} />
                  <span>{t(`advice.${action}`)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav className="strip" aria-label={t('night.pick')}>
          <h2>{t('night.pick')}</h2>
          <ul>
            {NIGHTS.map((night) => (
              <li key={night.id}>
                <a href={href.night(night.id)} aria-current={night.id === replay.id ? 'page' : undefined}>
                  <strong>{lang === 'hi' ? night.place_hi : night.place_en}</strong>
                  <span>{longDate(night.evening, lang)}</span>
                  <span className={`strip__outcome strip__outcome--${TONE[night.outcome]}`}>
                    {t(night.outcome === 'unknown' ? `state.${night.state}` : `outcome.${night.outcome}`)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <section className="sources">
          <h2>{t('sources.title')}</h2>
          <ul>
            {station && (
              <li>
                <a href={station.source_url} rel="noreferrer">
                  {t('source.station')}
                </a>
              </li>
            )}
            {replay.story.url && (
              <li>
                <a href={replay.story.url} rel="noreferrer">
                  {t('source.story')}
                </a>
              </li>
            )}
            <li>
              <a href="https://open-meteo.com/" rel="noreferrer">
                {t('source.forecast')}
              </a>
            </li>
          </ul>
          <p>
            <a href={href.proof}>{t('nav.proof')}</a>
          </p>
        </section>
      </div>
    </article>
  )
}
