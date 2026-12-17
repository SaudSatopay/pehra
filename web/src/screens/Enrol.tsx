/* Enrol a field: four steps, done by a helper sitting with the farmer. The first three
   are the farmer's and need no reading or typing: a tap for the place, pictures for the
   crop, festivals for the sowing date. Only the fourth, the helper's, has text boxes.
   The result is a card with the codes to scan and the farmer's own page. See design 5.4. */

import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ApiError, useApi } from '../api'
import type { EnrolReply, Reason, Sown } from '../api'
import { useSay, useSayPlace } from '../audio/say'
import { Lantern } from '../cloth/Lantern'
import { PLACES } from '../data/places'
import type { Crop } from '../data/types'
import { useLang } from '../i18n/lang'
import type { Key } from '../i18n/strings'
import { Picture } from '../pictures/Mandana'
import type { PictureName } from '../pictures/Mandana'
import { Qr } from '../pictures/Qr'
import { LangToggle } from '../shell/LangToggle'
import './enrol.css'

type Step = 'where' | 'what' | 'when' | 'who'
type Spot = { lat: number; lon: number }

const STEPS: Step[] = ['where', 'what', 'when', 'who']
const CROPS: Crop[] = ['vegetable', 'mustard', 'potato', 'nursery']
const SOWN: { value: Sown; pictures: PictureName[] }[] = [
  { value: 'before_dussehra', pictures: ['ravana'] },
  { value: 'dussehra_diwali', pictures: ['ravana', 'diya'] },
  { value: 'after_diwali', pictures: ['diya'] },
]
const FAILED: Partial<Record<Reason, Key>> = {
  no_key: 'enrol.no_key',
  refused: 'enrol.refused',
  not_connected: 'enrol.not_connected',
}

/** About a hundred metres: close enough for the weather, no closer than it needs to be. */
const round = (degrees: number) => Math.round(degrees * 1000) / 1000

export function Enrol({ helperKey }: { helperKey: string | null }) {
  const { t } = useLang()
  if (!helperKey) {
    return (
      <Frame>
        <p className="enrol__problem">{t('enrol.no_key')}</p>
      </Frame>
    )
  }
  return <Steps helperKey={helperKey} />
}

function Frame({ children }: { children: ReactNode }) {
  const { t } = useLang()
  return (
    <div className="enrol">
      <header className="enrol__head">
        <Lantern size={36} lit />
        <h1>{t('enrol.title')}</h1>
        <LangToggle speak />
      </header>
      {children}
    </div>
  )
}

function Steps({ helperKey }: { helperKey: string }) {
  const api = useApi()
  const { lang, t } = useLang()
  const say = useSay()
  const sayPlace = useSayPlace()
  const [step, setStep] = useState<Step>('where')
  const [spot, setSpot] = useState<Spot | null>(null)
  const [locating, setLocating] = useState(false)
  const [denied, setDenied] = useState(false)
  const [crop, setCrop] = useState<Crop | null>(null)
  const [sown, setSown] = useState<Sown | null>(null)
  const [name, setName] = useState('')
  const [nameEn, setNameEn] = useState('')
  const [neighbour, setNeighbour] = useState('')
  const [lowLying, setLowLying] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<Key | null>(null)
  const [made, setMade] = useState<EnrolReply | null>(null)

  function placed(at: Spot) {
    setSpot({ lat: round(at.lat), lon: round(at.lon) })
    setDenied(false)
    setStep('what')
  }

  function findHere() {
    say('enrol.here')
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined
    if (!geo) return setDenied(true)
    setLocating(true)
    geo.getCurrentPosition(
      (position) => {
        setLocating(false)
        placed({ lat: position.coords.latitude, lon: position.coords.longitude })
      },
      () => {
        setLocating(false)
        setDenied(true)
        say('enrol.here.denied')
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 },
    )
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!spot || !crop || !sown || !name.trim()) return
    setSaving(true)
    setFailure(null)
    try {
      const reply = await api.enrol(helperKey, {
        name: name.trim(), name_en: nameEn.trim(), neighbour_name: neighbour.trim(),
        lat: spot.lat, lon: spot.lon, crop, sown, low_lying: lowLying,
      })
      setMade(reply)
      say('enrol.done')
    } catch (error) {
      const reason = error instanceof ApiError ? error.reason : 'offline'
      setFailure(FAILED[reason] ?? 'enrol.offline')
    } finally {
      setSaving(false)
    }
  }

  function again() {
    setStep('where')
    setSpot(null)
    setCrop(null)
    setSown(null)
    setName('')
    setNameEn('')
    setNeighbour('')
    setLowLying(false)
    setMade(null)
  }

  if (made) return <Card made={made} again={again} />

  const index = STEPS.indexOf(step)
  return (
    <Frame>
      <div className="enrol__progress">
        <ol className="enrol__dots" aria-label={t('enrol.step', { n: index + 1 })}>
          {STEPS.map((s, i) => (
            <li key={s} data-state={i < index ? 'done' : i === index ? 'now' : 'next'} />
          ))}
        </ol>
        {index > 0 && (
          <button
            type="button"
            className="enrol__back"
            onClick={() => {
              say('enrol.back')
              setStep(STEPS[index - 1])
            }}
          >
            {t('enrol.back')}
          </button>
        )}
      </div>

      {step === 'where' && (
        <section className="enrol__step">
          <h2>{t('enrol.where')}</h2>
          <button type="button" className="choice choice--wide" disabled={locating} onClick={findHere}>
            <Picture name="here" size={72} />
            <span>{t('enrol.here')}</span>
          </button>
          {locating && <p className="enrol__note">{t('enrol.here.wait')}</p>}
          {denied && (
            <p className="enrol__problem" role="alert">
              {t('enrol.here.denied')}
            </p>
          )}
          <div className="villages" role="group" aria-label={t('enrol.village')}>
            <p className="enrol__note" aria-hidden="true">
              {t('enrol.village')}
            </p>
            {PLACES.map((place) => (
              <button key={place.id} type="button" className="village" onClick={() => {
                  sayPlace(place)
                  placed(place)
                }}
              >
                {lang === 'hi' ? place.name_hi : place.name_en}
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 'what' && (
        <section className="enrol__step">
          <h2>{t('enrol.what')}</h2>
          <div className="choices">
            {CROPS.map((option) => (
              <button
                key={option}
                type="button"
                className="choice"
                aria-pressed={crop === option}
                onClick={() => {
                  setCrop(option)
                  say(`crop.${option}` as Key)
                  setStep('when')
                }}
              >
                <Picture name={option} size={64} />
                <span>{t(`crop.${option}` as Key)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 'when' && (
        <section className="enrol__step">
          <h2>{t('enrol.when')}</h2>
          <div className="choices choices--festivals">
            {SOWN.map(({ value, pictures }) => (
              <button
                key={value}
                type="button"
                className="choice choice--festival"
                aria-pressed={sown === value}
                onClick={() => {
                  setSown(value)
                  say(`enrol.sown.${value}` as Key)
                  setStep('who')
                }}
              >
                <span className="choice__pictures">
                  {pictures.map((picture) => (
                    <Picture key={picture} name={picture} size={pictures.length > 1 ? 46 : 60} />
                  ))}
                </span>
                <span>{t(`enrol.sown.${value}` as Key)}</span>
              </button>
            ))}
            <button
              type="button"
              className="choice choice--unsure"
              aria-pressed={sown === 'unknown'}
              onClick={() => {
                setSown('unknown')
                say('enrol.sown.unknown')
                setStep('who')
              }}
            >
              <span>{t('enrol.sown.unknown')}</span>
            </button>
          </div>
        </section>
      )}

      {step === 'who' && (
        <form className="enrol__step enrol__form" onSubmit={save}>
          <h2>{t('enrol.who')}</h2>
          <p className="enrol__note">{t('enrol.helper')}</p>
          <ul className="enrol__chosen">
            {spot && <li>{t('enrol.place', { lat: spot.lat.toFixed(3), lon: spot.lon.toFixed(3) })}</li>}
            {crop && <li>{t(`crop.${crop}` as Key)}</li>}
            {sown && <li>{t(`enrol.sown.${sown}` as Key)}</li>}
          </ul>
          <label className="field">
            <span>{t('enrol.name')}</span>
            <input type="text" value={name} maxLength={40} required autoComplete="off" onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>{t('enrol.name_en')}</span>
            <input type="text" lang="en" value={nameEn} maxLength={40} autoComplete="off" onChange={(e) => setNameEn(e.target.value)} />
          </label>
          <label className="field">
            <span>{t('enrol.neighbour')}</span>
            <input type="text" value={neighbour} maxLength={40} autoComplete="off" onChange={(e) => setNeighbour(e.target.value)} />
          </label>
          <label className="tick">
            <input type="checkbox" checked={lowLying} onChange={(e) => setLowLying(e.target.checked)} />
            <span>{t('enrol.low_lying')}</span>
          </label>
          {failure && (
            <p className="enrol__problem" role="alert">
              {t(failure)}
            </p>
          )}
          <button type="submit" className="enrol__save" disabled={saving || !name.trim()}>
            {t(saving ? 'enrol.saving' : 'enrol.save')}
          </button>
        </form>
      )}
    </Frame>
  )
}

function Card({ made, again }: { made: EnrolReply; again: () => void }) {
  const { t } = useLang()
  return (
    <Frame>
      <section className="card">
        <h2>{t('enrol.done')}</h2>
        <p className="enrol__note">{t('enrol.card')}</p>
        <div className="card__codes">
          {made.telegram ? (
            <>
              <figure>
                <Qr text={made.telegram} label={t('enrol.qr.farmer')} />
                <figcaption>{t('enrol.qr.farmer')}</figcaption>
              </figure>
              {made.neighbour_telegram && (
                <figure>
                  <Qr text={made.neighbour_telegram} label={t('enrol.qr.neighbour')} />
                  <figcaption>{t('enrol.qr.neighbour')}</figcaption>
                </figure>
              )}
            </>
          ) : (
            <p className="enrol__note">{t('enrol.no_bot')}</p>
          )}
          <figure>
            <Qr text={made.page} label={t('enrol.qr.page')} />
            <figcaption>
              {t('enrol.qr.page')}
              <br />
              <a href={made.page} className="card__link">
                {made.page}
              </a>
            </figcaption>
          </figure>
        </div>
        <div className="card__actions">
          <button type="button" className="enrol__save" onClick={() => window.print()}>
            {t('enrol.print')}
          </button>
          <button type="button" className="enrol__back" onClick={again}>
            {t('enrol.another')}
          </button>
        </div>
      </section>
    </Frame>
  )
}
