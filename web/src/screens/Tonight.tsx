/* The farmer's page, opened by a personal link. One screen, nothing to scroll, no menu.
   Voice first: every picture speaks when tapped, and every answer is confirmed aloud
   and by a stamp that takes the place of the buttons. See docs/design.md 5.3 and 5.8. */

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ApiError, useApi } from '../api'
import type { Answer, Reason, TonightReply } from '../api'
import { player } from '../audio/player'
import type { Voice } from '../audio/player'
import { useSay } from '../audio/say'
import { Cloth } from '../cloth/Cloth'
import { Lantern } from '../cloth/Lantern'
import { PRACTICE_TOKEN } from '../data/practiceToken'
import type { Advice, State } from '../data/types'
import { longDate, shortDate } from '../i18n/format'
import { keep, keepVoice, kept, keptVoice } from '../offline'
import { useLang } from '../i18n/lang'
import type { Key } from '../i18n/strings'
import { Picture } from '../pictures/Mandana'
import type { PictureName } from '../pictures/Mandana'
import { href } from '../router'
import { LangToggle } from '../shell/LangToggle'
import './tonight.css'

type Loaded =
  | { key: string; reply: TonightReply; savedAt?: string }
  | { key: string; failed: Reason }

/** A page left open this long is asked for again when the phone comes back to it. */
const STALE_AFTER_MS = 5 * 60 * 1000

export function Tonight({ token }: { token: string }) {
  const api = useApi()
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [practiceNight, setPracticeNight] = useState<TonightReply | null | 'failed'>(null)
  const practice = token === PRACTICE_TOKEN
  const key = `${token}#${attempt}`
  const loadedAt = useRef<number | null>(null) // when the page last had an answer
  const again = () => setAttempt((n) => n + 1)

  // A phone keeps a tab for days. Coming back to it, the page asks for tonight again rather
  // than show yesterday's verdict as tonight's.
  useEffect(() => {
    if (practice) return
    const back = () => {
      const at = loadedAt.current
      if (document.visibilityState === 'visible' && at !== null && Date.now() - at > STALE_AFTER_MS) again()
    }
    document.addEventListener('visibilitychange', back)
    window.addEventListener('pageshow', back)
    return () => {
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('pageshow', back)
    }
  }, [practice])

  // The practice night comes from the recorded nights, which only the practice page downloads.
  useEffect(() => {
    if (!practice) return
    let live = true
    import('../data/practice').then(
      ({ practiceReply }) => live && setPracticeNight(practiceReply()),
      () => live && setPracticeNight('failed'), // offline, and never opened online before
    )
    return () => {
      live = false
    }
  }, [practice, attempt])

  useEffect(() => {
    if (practice) return
    let live = true
    api.tonight(token).then(
      (reply) => {
        loadedAt.current = Date.now()
        keep(token, reply)
        if (reply.night?.audio) void keepVoice(token, reply.night.evening, reply.night.audio)
        if (live) setLoaded({ key, reply })
      },
      (error: unknown) => {
        if (!live) return
        const reason = error instanceof ApiError ? error.reason : 'offline'
        // With no network, the last verdict this phone saw, dated, beats an empty screen.
        const last = reason === 'offline' ? kept(token) : null
        loadedAt.current = Date.now()
        setLoaded(last ? { key, reply: last.reply, savedAt: last.saved } : { key, failed: reason })
      },
    )
    return () => {
      live = false
    }
  }, [api, token, key, practice])

  useEffect(() => () => player.stop(), [])

  if (practice) {
    if (practiceNight === 'failed') return <Failure reason="offline" retry={again} />
    if (!practiceNight) return <Message say="farmer.loading" picture="moon" />
    return <FarmerPage key="practice" token={token} reply={practiceNight} practice reload={again} />
  }
  // While the page is asked for again, the last answer stays on screen until the new one comes.
  if (!loaded || ('failed' in loaded && loaded.key !== key)) return <Message say="farmer.loading" picture="moon" />
  if ('failed' in loaded) return <Failure reason={loaded.failed} retry={again} />
  return (
    <FarmerPage key={loaded.key} token={token} reply={loaded.reply} practice={false} savedAt={loaded.savedAt}
      reload={again} />
  )
}

/* ---------- the page itself ---------- */

const ADVICE_PICTURE: Record<Advice, PictureName> = {
  water_evening: 'water',
  cover_nursery: 'cover',
  no_hoeing: 'hoe',
}

type Look = { tone: 'frost' | 'care' | 'safe' | 'unknown'; shape: 'crystal' | 'half' | 'moon' | 'plain' }

const LOOK: Record<State, Look> = {
  CALL: { tone: 'frost', shape: 'crystal' },
  HEADS_UP: { tone: 'care', shape: 'half' },
  QUIET: { tone: 'safe', shape: 'moon' },
  NOT_AT_RISK: { tone: 'safe', shape: 'moon' },
  STALE: { tone: 'unknown', shape: 'plain' },
}

/* How far down the cloth the frost reaches, and how much of the field it whitens. */
const SKY: Record<State | 'waiting' | 'morning', { frost: number; field: number }> = {
  CALL: { frost: 1, field: 0.85 },
  HEADS_UP: { frost: 0.7, field: 0.25 },
  QUIET: { frost: 0.3, field: 0 },
  NOT_AT_RISK: { frost: 0.3, field: 0 },
  STALE: { frost: 0.45, field: 0 },
  waiting: { frost: 0.15, field: 0 },
  morning: { frost: 0.55, field: 0.45 },
}

/** The hour in India now, as a clock hour such as 17.5. */
function hourInIndia(): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata',
  }).formatToParts(new Date())
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return part('hour') + part('minute') / 60
}

/** The date in India of an instant, as 2026-12-13. */
function dayInIndia(instant: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(instant))
}

/* The night runs 18:00 to 09:00, India time. */
const NIGHT_ENDS = 9
const WATCH_DONE = 17 // the 4:30 decision has had time to arrive

/** The evening whose night it is now, in India: before 9 AM still last night's. */
function eveningNow(): string {
  const today = dayInIndia(new Date().toISOString())
  if (hourInIndia() >= NIGHT_ENDS) return today
  const day = new Date(`${today}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() - 1)
  return day.toISOString().slice(0, 10)
}

/** After the evening watch and before the night ends, a missing verdict is news in itself. */
function watchShouldHaveSpoken(): boolean {
  const hour = hourInIndia()
  return hour >= WATCH_DONE || hour < NIGHT_ENDS
}

const isState = (value: string): value is State => value in LOOK

function FarmerPage({ token, reply, practice, savedAt, reload }: {
  token: string; reply: TonightReply; practice: boolean; savedAt?: string; reload: () => void
}) {
  const api = useApi()
  const { lang, t } = useLang()
  const say = useSay()
  const { morning, field } = reply
  const offline = savedAt !== undefined
  // Online, a verdict is shown only for the night it is now: from 9 AM last night's is history
  // (the strip of dots keeps it). Offline, the kept verdict is shown with its date instead.
  const live = !practice && !offline
  const night = live && reply.night && reply.night.evening !== eveningNow() ? null : reply.night
  const [answer, setAnswer] = useState<Answer | null>(night?.answer ?? null)
  const [frostSeen, setFrostSeen] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [tapFailed, setTapFailed] = useState(false)
  const [voice, setVoice] = useState<Voice | null>(null)
  const [keptSrc, setKeptSrc] = useState<string | null>(null)
  const evening = night?.evening ?? null

  useEffect(() => player.subscribe(setVoice), [])
  // The copy on the phone plays first: it needs no network, and its link never expires.
  useEffect(() => {
    if (!evening || practice) return
    let live = true
    let made: string | null = null
    void keptVoice(token, evening).then((src) => {
      made = src
      if (live) setKeptSrc(src)
    })
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [evening, practice, token])

  const asking = Boolean(morning && !morning.answered && (!night || night.evening === morning.evening))
  // A state this page does not know (a newer server) is shown as "not known", never as a blank.
  const given = night?.state ?? (live && watchShouldHaveSpoken() ? 'STALE' : null)
  const state: State | null = given === null ? null : isState(given) ? given : 'STALE'
  const callOpen = state === 'CALL' && !answer && !asking
  const sky = asking ? SKY.morning : state ? SKY[state] : SKY.waiting
  // A verdict is always shown on the night sky, whatever the hour, so its word stands out on
  // deep indigo. Only the morning question gets the dawn, and the wait for 4:30 the real hour.
  const hour = asking ? 7.5 : state ? 20.5 : hourInIndia()

  /** A tap the server refuses means the page is out of date (the night has moved on). */
  function failed(error: unknown) {
    if (error instanceof ApiError && error.reason === 'refused') return reload()
    setTapFailed(true)
    say('farmer.tap_failed')
  }

  async function confirm(given: Answer) {
    player.arm()
    setBusy(true)
    setTapFailed(false)
    try {
      if (!practice) await api.confirm(token, given)
      setAnswer(given)
      say(given === 'done' ? 'farmer.stamp.done' : 'farmer.stamp.cannot')
    } catch (error) {
      failed(error)
    } finally {
      setBusy(false)
    }
  }

  async function answerMorning(frost: boolean) {
    player.arm()
    setBusy(true)
    setTapFailed(false)
    try {
      if (!practice) await api.morning(token, frost)
      setFrostSeen(frost)
      say('farmer.morning.thanks')
    } catch (error) {
      failed(error)
    } finally {
      setBusy(false)
    }
  }

  function listen() {
    player.arm()
    if (asking) return say('farmer.morning.ask')
    if (night?.message) {
      void player.play({
        src: keptSrc ?? (offline ? null : night.audio) ?? undefined,
        text: lang === 'hi' ? night.message.hi : night.message.en,
        lang,
      })
      return
    }
    say(state ? (`farmer.say.${state}` as Key) : 'farmer.say.waiting')
  }

  const crop = t(`crop.${field.crop}` as Key)
  const label = practice ? t('farmer.practice') : field.label === 'SIMULATED' ? t('label.SIMULATED') : null

  return (
    <div
      className={`farmer farmer--${asking ? 'morning' : LOOK[state ?? 'STALE'].tone}${practice || offline ? ' farmer--noted' : ''}`}
    >
      <header className="farmer__head">
        <Picture name={field.crop} size={40} className="farmer__crop" />
        <div className="farmer__who">
          <p className="farmer__name">
            {t('farmer.field', { name: lang === 'en' && field.name_en ? field.name_en : field.name })}
          </p>
          <p className="farmer__meta">
            {crop}
            {label && <span className="farmer__label">{label}</span>}
          </p>
        </div>
        <LangToggle speak />
      </header>

      {practice && night && (
        <p className="farmer__practice">{t('farmer.practice.note', { date: longDate(night.evening, lang) })}</p>
      )}
      {offline && (
        <button type="button" className="farmer__offline" onClick={() => say('farmer.offline.old')}>
          <span>{t('farmer.offline.old')}</span>{' '}
          <strong>{shortDate(night?.evening ?? dayInIndia(savedAt), lang)}</strong>
        </button>
      )}

      <Cloth
        className="farmer__sky"
        intro
        hour={hour}
        frost={sky.frost}
        fieldFrost={sky.field}
        lit={state === 'CALL' && !asking}
        lanternX={0.84}
        skyTop={0.06}
        fieldTop={0.84}
        label={t('farmer.cloth')}
      >
        {() =>
          asking ? (
            <div className="sky-verdict sky-verdict--ask" data-testid="verdict" data-tone="ask" data-shape="leaf">
              <p className="sky-verdict__question">
                <span className="sky-verdict__pool">{t('farmer.morning.ask')}</span>
              </p>
            </div>
          ) : (
            <Verdict state={state} low={night?.low ?? null} />
          )
        }
      </Cloth>

      <div className="farmer__tools">
        <button type="button" className="listen" data-playing={voice ? 'true' : 'false'} onClick={listen}>
          <span className="listen__ring" aria-hidden="true">
            <Picture name="speaker" size={38} />
          </span>
          <span className="listen__word">{t('farmer.listen')}</span>
        </button>
        {!asking &&
          (state === 'CALL' || state === 'HEADS_UP') &&
          night?.advice.map((advice) => (
            <button
              key={advice}
              type="button"
              className="todo"
              onClick={() => say(`farmer.advice.${advice}.say` as Key)}
            >
              <Picture name={ADVICE_PICTURE[advice]} size={40} />
              <span>{t(`farmer.advice.${advice}` as Key)}</span>
            </button>
          ))}
      </div>

      <div className="farmer__act">
        {asking ? (
          frostSeen === null ? (
            <div className="leaves">
              <button type="button" className="leaf leaf--frost" disabled={busy} onClick={() => answerMorning(true)}>
                <Picture name="frost_leaf" size={64} />
                <span>{t('farmer.morning.frost')}</span>
              </button>
              <button type="button" className="leaf leaf--green" disabled={busy} onClick={() => answerMorning(false)}>
                <Picture name="green_leaf" size={64} />
                <span>{t('farmer.morning.clear')}</span>
              </button>
            </div>
          ) : (
            <Stamp>{t('farmer.morning.thanks')}</Stamp>
          )
        ) : callOpen ? (
          <div className="answers">
            <button type="button" className="answer answer--done" disabled={busy} onClick={() => confirm('done')}>
              <Picture name="done" size={46} />
              <svg className="answer__tick" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                <path d="M4 13l5 5L20 6" />
              </svg>
              <span>{t('farmer.done')}</span>
            </button>
            <button type="button" className="answer answer--cannot" disabled={busy} onClick={() => confirm('cannot')}>
              <Picture name="neighbour" size={34} />
              <span>{t('farmer.cannot')}</span>
            </button>
          </div>
        ) : answer ? (
          <Stamp>{t(answer === 'done' ? 'farmer.stamp.done' : 'farmer.stamp.cannot')}</Stamp>
        ) : (
          <p className="farmer__say">{t(state ? (`farmer.say.${state}` as Key) : 'farmer.say.waiting')}</p>
        )}
        {busy && (
          <p className="farmer__sending" role="status">
            {t('farmer.sending')}
          </p>
        )}
        {tapFailed && (
          <p className="farmer__error" role="alert">
            {t('farmer.tap_failed')}
          </p>
        )}
      </div>

      <Week week={reply.week} />
    </div>
  )
}

function Verdict({ state, low }: { state: State | null; low: number | null }) {
  const { t } = useLang()
  const look = state ? LOOK[state] : ({ tone: 'unknown', shape: 'plain' } as Look)
  const word = t(state ? (`farmer.word.${state}` as Key) : 'farmer.word.waiting')
  return (
    <div className="sky-verdict" data-testid="verdict" data-tone={look.tone} data-shape={look.shape}>
      <div className="sky-verdict__words">
        <div className="sky-verdict__top">
          <p className="sky-verdict__when">{t('farmer.tonight')}</p>
          <Mark shape={look.shape} />
        </div>
        <p className="sky-verdict__word" data-long={word.length > 5 ? 'true' : undefined}>
          {word}
        </p>
        {low !== null && state !== 'STALE' && (
          <p className="sky-verdict__low">
            <Picture name="thermometer" size={28} />
            <span>{t('farmer.low', { t: low < 0 ? `−${-low}` : low })}</span>
          </p>
        )}
      </div>
    </div>
  )
}

/** The verdict's shape, so it never rests on colour alone: a frost crystal, half a crystal, a moon. */
function Mark({ shape }: { shape: Look['shape'] }) {
  if (shape === 'plain') return null
  return (
    <svg className={`sky-verdict__mark sky-verdict__mark--${shape}`} viewBox="0 0 64 64" aria-hidden="true">
      {shape === 'moon' ? (
        <path d="M40 8a24 24 0 100 48 19 19 0 010-48z" />
      ) : (
        <g strokeDasharray={shape === 'half' ? '3 5' : undefined}>
          {[0, 60, 120].map((turn) => (
            <g key={turn} transform={`rotate(${turn} 32 32)`}>
              <path d="M32 4v56M32 14l-7-7M32 14l7-7M32 50l-7 7M32 50l7 7" />
            </g>
          ))}
        </g>
      )}
    </svg>
  )
}

function Stamp({ children }: { children: string }) {
  return (
    <div className="seal" role="status">
      <Lantern size={40} lit />
      <p>{children}</p>
    </div>
  )
}

function Week({ week }: { week: TonightReply['week'] }) {
  const { lang, t } = useLang()
  if (week.length === 0) return null
  const nights = [...week].reverse()
  const said = nights
    .map((n) => t('farmer.week.night', { date: shortDate(n.evening, lang), state: t(`state.${n.state}` as Key) }))
    .join('; ')
  return (
    <div className="week" role="img" aria-label={t('farmer.week', { nights: said })}>
      {nights.map((n) => (
        <svg key={n.evening} viewBox="0 0 20 20" width="20" height="20" data-night={n.state}>
          <circle cx="10" cy="10" r="7" className={`week__dot week__dot--${n.state.toLowerCase()}`} />
          {n.state === 'HEADS_UP' && <circle cx="10" cy="10" r="2.5" className="week__core" />}
        </svg>
      ))}
    </div>
  )
}

/* ---------- when there is nothing to show ---------- */

function Message({ say: line, picture, children }: { say: Key; picture: PictureName; children?: ReactNode }) {
  const { t } = useLang()
  const say = useSay()
  return (
    <div className="farmer farmer--message">
      <header className="farmer__head farmer__head--plain">
        <Lantern size={36} />
        <LangToggle speak />
      </header>
      <div className="farmer__notice">
        <Picture name={picture} size={96} framed />
        <p>{t(line)}</p>
        {children}
        <button type="button" className="listen listen--small" onClick={() => say(line)}>
          <span className="listen__ring" aria-hidden="true">
            <Picture name="speaker" size={30} />
          </span>
          <span className="listen__word">{t('farmer.listen')}</span>
        </button>
      </div>
    </div>
  )
}

function Failure({ reason, retry }: { reason: Reason; retry: () => void }) {
  const { t } = useLang()
  const say = useSay()
  if (reason === 'not_found') {
    return (
      <Message say="farmer.missing" picture="neighbour">
        <p className="farmer__do">{t('farmer.missing.do')}</p>
      </Message>
    )
  }
  if (reason === 'not_connected') {
    return (
      <Message say="farmer.not_connected" picture="sky">
        <a className="farmer__link" href={href.tonight(PRACTICE_TOKEN)} onClick={() => say('farmer.open_practice')}>
          {t('farmer.open_practice')}
        </a>
      </Message>
    )
  }
  return (
    <Message say="farmer.offline" picture="moon">
      <button
        type="button"
        className="farmer__retry"
        onClick={() => {
          say('farmer.loading')
          retry()
        }}
      >
        {t('farmer.retry')}
      </button>
    </Message>
  )
}
