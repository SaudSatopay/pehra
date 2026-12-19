/* The first page's night, as a film the reader scrolls: one real night at Fatehpur from 4 PM
   to 8:30 AM. The forecast is drawn, then Pehra's estimate, the danger line holds, the call
   goes out, the night passes, frost grows on the seedlings, and the thermometer's reading is
   marked at dawn. Every line, dot and colour is a number from the night's file.
   With reduced motion (or before any script has run) the same picture stands still at dawn,
   with the night's moments set out beneath it as a list. */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { player } from '../audio/player'
import type { Replay } from '../data/types'
import { clock, degrees, hourLabel } from '../i18n/format'
import { useLang } from '../i18n/lang'
import type { Key } from '../i18n/strings'
import { href } from '../router'
import { growField } from './field'
import { drawFrost, growFrost } from './frost'
import { frameFor, NIGHT_MINUTES, nightScale } from './scale'
import { skyAt } from './sky'
import './film.css'

const DECIDED = 30 // 4:30 PM
const GRADED = 16.5 * 60 // 8:30 AM
// Where each line is named: on a wide screen the forecast at 8 PM, above its line, and the
// estimate at 8 PM, under its range; on a phone the forecast at 2 AM, the estimate at 10 PM.
const LABEL_FORECAST = 10 * 60
const LABEL_ESTIMATE = 4 * 60

/** The film's beats, as shares of the scroll. */
const BEATS = [
  { id: 'forecast', from: 0.09, to: 0.23 },
  { id: 'gap', from: 0.23, to: 0.38 },
  { id: 'call', from: 0.38, to: 0.53 },
  { id: 'night', from: 0.53, to: 0.77 },
  { id: 'dawn', from: 0.77, to: 0.89 },
  { id: 'graded', from: 0.89, to: 1.01 },
] as const

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
const smooth = (a: number, b: number, v: number) => {
  const s = clamp((v - a) / (b - a))
  return s * s * (3 - 2 * s)
}

function wantsMotion(): boolean {
  if (import.meta.env.MODE === 'test') return false
  if (typeof window === 'undefined' || typeof matchMedia !== 'function') return false
  return !matchMedia('(prefers-reduced-motion: reduce)').matches
}

type Size = { width: number; height: number }

export function Film({ replay, hero }: { replay: Replay; hero: ReactNode }) {
  const { lang, t } = useLang()
  const rootRef = useRef<HTMLElement>(null)
  const pictureRef = useRef<HTMLDivElement>(null)
  const frostRef = useRef<HTMLCanvasElement>(null)
  const [moving] = useState(wantsMotion)
  const [size, setSize] = useState<Size>({ width: 1280, height: 800 })

  useLayoutEffect(() => {
    const picture = pictureRef.current
    if (!picture || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setSize({ width: Math.round(width), height: Math.round(height) })
    })
    observer.observe(picture)
    return () => observer.disconnect()
  }, [])

  const box = useMemo(() => frameFor(size.width, size.height), [size])
  const scale = useMemo(() => nightScale(replay, box), [replay, box])
  const wide = size.width >= 900
  const field = useMemo(() => growField(box, 1913, wide), [box, wide])
  const frost = useMemo(() => growFrost(field.seeds, 2026), [field])

  const { x, y, threshold, station } = scale
  const estimate = replay.decision.estimate
  const forecastLow = estimate?.forecast_min ?? 0
  const dawn = station?.minutes ?? 15 * 60
  const hasStation = station !== null
  const callAt = replay.decision.call_time
    ? (Number(replay.decision.call_time.slice(0, 2)) - 16) * 60 + Number(replay.decision.call_time.slice(3, 5))
    : 90
  const crossing = scale.crossing(scale.estimate, threshold) ?? dawn
  const frostFrom = scale.crossing(scale.estimate, threshold + 2) ?? crossing - 90
  const at = (minutes: number) => clock(scale.start + minutes * 60000, lang)
  const place = lang === 'hi' ? replay.place.name_hi : replay.place.name_en
  const farmer = lang === 'hi' ? replay.farmer.name : replay.farmer.name_en
  const gapDegrees = station ? forecastLow - station.value : 0

  const forecastPath = scale.lines.forecast.path(x, y)
  const estimatePath = scale.lines.estimate.path(x, y)
  // Pehra's range for the field: along the high edge, then back along the low one.
  const band = useMemo(() => {
    const high = scale.lines.high.path(x, y)
    if (!high) return ''
    const low = Array.from({ length: 69 }, (_, i) => {
      const m = NIGHT_MINUTES * (1 - i / 68)
      return `L${x(m).toFixed(1)},${y(scale.lines.low.valueAt(m) ?? threshold).toFixed(1)}`
    }).join('')
    return `${high}${low}Z`
  }, [scale, x, y, threshold])

  const hours = [2, 5, 8, 11, 14, 17].map((h) => h * 60)
  const ticks = [0, 5, 10, 15, 20].filter((d) => d <= scale.warmest && y(d) <= box.soil - 4)

  const beatText = (id: (typeof BEATS)[number]['id']): { when: string; text: string } => {
    switch (id) {
      case 'forecast':
        return { when: at(DECIDED), text: t('film.beat.forecast', { forecast: degrees(forecastLow) }) }
      case 'gap':
        return {
          when: at(DECIDED),
          text: t('film.beat.gap', {
            place, gap: degrees(estimate?.gap_used ?? 0),
            estimate: degrees(estimate?.mean ?? 0), sd: degrees(estimate?.sd ?? 0),
          }),
        }
      case 'call':
        return { when: at(callAt), text: t('film.beat.call', { t: degrees(threshold, 0) }) }
      case 'night':
        return { when: at(crossing), text: t('film.beat.night', { time: at(Math.round(crossing / 5) * 5), t: degrees(threshold, 0) }) }
      case 'dawn':
        return {
          when: at(dawn),
          text: t('film.beat.dawn', { station: degrees(station?.value ?? 0), gap: degrees(gapDegrees) }),
        }
      case 'graded':
        return { when: at(GRADED), text: t('film.beat.graded', { outcome: t(`outcome.${replay.outcome}` as Key) }) }
    }
  }

  // Everything that moves with the scroll is set here, straight onto the elements: React draws
  // the picture once for each size, and this moves it.
  useEffect(() => {
    const root = rootRef.current
    const canvas = frostRef.current
    if (!root || !canvas) return
    const part = <T extends Element = SVGElement>(name: string) => root.querySelector<T>(`[data-part="${name}"]`)
    const ctx = canvas.getContext('2d')
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(box.width * ratio)
    canvas.height = Math.round(box.height * ratio)
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0)

    const heroEl = part<HTMLElement>('hero')
    const sky = part<HTMLElement>('sky')
    const grid = part('grid')
    const forecastClip = part('forecast-clip')
    const estimateClip = part('estimate-clip')
    const danger = part('danger')
    const cursor = part('cursor')
    const cursorTime = part('cursor-time')
    const fDot = part('f-dot')
    const eDot = part('e-dot')
    const fValue = part('f-value')
    const eValue = part('e-value')
    const call = part('call')
    const stationMark = part('station')
    const caliper = part('caliper')
    const leaves = part('leaves')
    const fLabel = part('f-label')
    const eLabel = part('e-label')
    const cue = part<HTMLElement>('cue')
    const beats = [...root.querySelectorAll<HTMLElement>('[data-beat]')]
    const span = box.right - box.left + 4
    let lastFrost = -1
    let lastHour = -1

    function apply(p: number) {
      const heroOut = smooth(0.035, 0.1, p)
      if (heroEl) {
        heroEl.style.opacity = String(1 - heroOut)
        heroEl.style.transform = `translate3d(0, ${-heroOut * 36}px, 0)`
        heroEl.style.visibility = heroOut >= 0.999 ? 'hidden' : 'visible'
      }
      if (cue) cue.style.opacity = String(1 - smooth(0.005, 0.03, p))
      const chartIn = smooth(0.07, 0.12, p)
      grid?.setAttribute('opacity', chartIn.toFixed(3))
      fLabel?.setAttribute('opacity', smooth(0.17, 0.21, p).toFixed(3))
      eLabel?.setAttribute('opacity', smooth(0.32, 0.36, p).toFixed(3))
      forecastClip?.setAttribute('width', (box.left + span * smooth(0.1, 0.2, p)).toFixed(1))
      estimateClip?.setAttribute('width', (box.left + span * smooth(0.26, 0.36, p)).toFixed(1))
      danger?.setAttribute('opacity', smooth(0.27, 0.31, p).toFixed(3))

      // The hour: held at 4:30 PM while the evening's numbers are read, then the night runs.
      const minutes =
        p < 0.4 ? DECIDED
          : p < 0.53 ? DECIDED + (callAt - DECIDED) * smooth(0.395, 0.43, p)
            : p < 0.89 ? callAt + (dawn - callAt) * smooth(0.54, 0.77, p)
              : dawn + (GRADED - dawn) * smooth(0.9, 0.95, p)
      const cursorIn = smooth(0.37, 0.4, p)
      cursor?.setAttribute('opacity', cursorIn.toFixed(3))
      cursor?.setAttribute('transform', `translate(${x(minutes).toFixed(1)} 0)`)
      if (cursorTime) cursorTime.textContent = clock(scale.start + Math.round(minutes / 5) * 5 * 60000, lang)
      const fv = scale.lines.forecast.valueAt(minutes)
      const ev = scale.lines.estimate.valueAt(minutes)
      if (fv !== null) {
        fDot?.setAttribute('cy', y(fv).toFixed(1))
        fValue?.setAttribute('y', (y(fv) - 9).toFixed(1))
        if (fValue) fValue.textContent = `${degrees(fv)}°`
      }
      if (ev !== null) {
        eDot?.setAttribute('cy', y(ev).toFixed(1))
        eValue?.setAttribute('y', (y(ev) + 19).toFixed(1))
        if (eValue) eValue.textContent = `${degrees(ev)}°`
        // At the thermometer's minute its own reading speaks; the estimate's figure steps aside.
        eValue?.setAttribute('opacity', Math.abs(minutes - dawn) < 45 && hasStation ? '0' : '1')
      }
      const flip = x(minutes) > box.width * 0.84
      for (const label of [fValue, eValue]) {
        label?.setAttribute('x', flip ? '-9' : '9')
        label?.setAttribute('text-anchor', flip ? 'end' : 'start')
      }
      call?.setAttribute('opacity', smooth(0.42, 0.46, p).toFixed(3))
      stationMark?.setAttribute('opacity', smooth(0.775, 0.8, p).toFixed(3))
      caliper?.setAttribute('opacity', smooth(0.8, 0.84, p).toFixed(3))

      // The sky follows the hour; frost follows the field's cooling, from two degrees above
      // danger to dawn.
      const hour = 16 + minutes / 60
      if (Math.abs(hour - lastHour) > 0.01 && sky) {
        lastHour = hour
        const [top, mid, low] = skyAt(hour)
        sky.style.setProperty('--sky-top', top)
        sky.style.setProperty('--sky-mid', mid)
        sky.style.setProperty('--sky-low', low)
      }
      const grown = smooth(frostFrom, dawn, minutes)
      if (Math.abs(grown - lastFrost) > 0.002 && ctx) {
        lastFrost = grown
        drawFrost(ctx, frost, grown * 1.02, box.width, box.height)
        if (leaves instanceof SVGElement) leaves.style.setProperty('--rime', grown.toFixed(3))
      }

      for (const beat of beats) {
        const spec = BEATS.find((b) => b.id === beat.dataset.beat)
        if (!spec) continue
        const shown = smooth(spec.from, spec.from + 0.02, p) * (1 - smooth(spec.to - 0.02, spec.to, p))
        beat.style.opacity = String(shown)
        beat.style.transform = `translate3d(0, ${(1 - shown) * 8}px, 0)`
        beat.style.visibility = shown <= 0.001 ? 'hidden' : 'visible'
      }
    }

    if (!moving) {
      apply(1)
      // A still night shows its whole story: every beat, the frost grown, the cursor away.
      for (const beat of beats) {
        beat.style.opacity = ''
        beat.style.transform = ''
        beat.style.visibility = ''
      }
      if (heroEl) {
        heroEl.style.opacity = ''
        heroEl.style.transform = ''
        heroEl.style.visibility = ''
      }
      cursor?.setAttribute('opacity', '0')
      return
    }

    let target = 0
    let shown = -1
    let frame = 0
    const read = () => {
      const rect = root.getBoundingClientRect()
      const run = rect.height - window.innerHeight
      target = run > 0 ? clamp(-rect.top / run) : 0
    }
    const tick = () => {
      frame = 0
      const next = shown < 0 ? target : shown + (target - shown) * 0.22
      shown = Math.abs(next - target) < 0.0004 ? target : next
      apply(shown)
      if (shown !== target) frame = requestAnimationFrame(tick)
    }
    const onScroll = () => {
      read()
      if (!frame) frame = requestAnimationFrame(tick)
    }
    read()
    shown = target
    apply(shown)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [box, scale, frost, moving, lang, callAt, dawn, hasStation, frostFrom, x, y])

  async function hearCall() {
    if (!replay.message) return
    player.arm()
    await player.play({ src: `${import.meta.env.BASE_URL}${replay.message.audio}`, text: replay.message.hi, lang: 'hi' })
  }

  const firstWords = replay.message?.hi.split('।').slice(0, 3).join('।') + '।'
  const voiceNote = replay.message && (
    <figure className="voice">
      <div className="voice__note">
        <button type="button" className="voice__play" onClick={hearCall} aria-label={t('call.hear')}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M7 4.5v11l9-5.5z" />
          </svg>
        </button>
        <svg className="voice__wave" viewBox="0 0 120 24" aria-hidden="true" preserveAspectRatio="none">
          {Array.from({ length: 30 }, (_, i) => {
            const h = 4 + Math.abs(Math.sin(i * 1.7) * 9 + Math.sin(i * 0.53) * 7)
            return <rect key={i} x={i * 4} y={12 - h / 2} width="2" height={h} rx="1" />
          })}
        </svg>
      </div>
      <figcaption>
        <span lang="hi" className="voice__words">{firstWords}</span>
        <span className="voice__to">
          {t('call.to', { name: farmer })} <span className="voice__tag">{t('label.SIMULATED')}</span>
        </span>
      </figcaption>
    </figure>
  )
  const flipStation = station !== null && x(station.minutes) > box.width * 0.7

  return (
    <section ref={rootRef} className={`film ${moving ? 'film--moving' : 'film--still'}`} aria-labelledby="film-title">
      <div className="film__stage">
        <div ref={pictureRef} className="film__picture">
          <div className="film__sky" data-part="sky" />
          <svg className="film__field" viewBox={`0 0 ${box.width} ${box.height}`} aria-hidden="true" focusable="false">
            <rect className="film__soil" x="0" y={box.soil} width={box.width} height={box.height - box.soil} />
            <path className="film__stems" d={field.stems} />
            <g className="film__leaves" data-part="leaves">
              {field.leaves.map((l, i) => (
                <g key={i}>
                  <path className="film__leaf" d={l.d} />
                  <path className="film__rib" d={l.rib} />
                </g>
              ))}
            </g>
          </svg>
          <canvas ref={frostRef} className="film__frost" aria-hidden="true" />
          <svg
            className="film__chart"
            viewBox={`0 0 ${box.width} ${box.height}`}
            role="img"
            aria-label={t('film.label', { place })}
          >
            <defs>
              <clipPath id="film-forecast-clip">
                <rect data-part="forecast-clip" x="0" y="0" width={box.width} height={box.height} />
              </clipPath>
              <clipPath id="film-estimate-clip">
                <rect data-part="estimate-clip" x="0" y="0" width={box.width} height={box.height} />
              </clipPath>
            </defs>

            <g className="film__grid" data-part="grid">
              {ticks.map((d) => (
                <g key={d}>
                  <line x1={box.left} x2={box.right} y1={y(d)} y2={y(d)} className="film__gridline" />
                  <text x={box.right + 8} y={y(d) + 4} className="film__tick">{`${d}°`}</text>
                </g>
              ))}
              {hours.map((m) => (
                <g key={m}>
                  <line x1={x(m)} x2={x(m)} y1={box.top - 6} y2={box.danger} className="film__gridline" />
                  <line x1={x(m)} x2={x(m)} y1={box.soil} y2={box.soil + 5} className="film__hourtick" />
                  <text x={x(m)} y={box.soil + 22} textAnchor="middle" className="film__tick">
                    {hourLabel(scale.start + m * 60000, lang)}
                  </text>
                </g>
              ))}
            </g>

            <g className="film__danger" data-part="danger">
              <line x1={0} x2={box.width} y1={box.danger} y2={box.danger} />
              <text x={box.left} y={box.danger - 9}>{t('film.danger', { t: degrees(threshold, 0) })}</text>
            </g>

            <g clipPath="url(#film-estimate-clip)">
              <path className="film__band" d={band} />
            </g>
            <g clipPath="url(#film-forecast-clip)">
              <path className="film__forecast" d={forecastPath} />
            </g>
            <g clipPath="url(#film-estimate-clip)">
              <path className="film__estimate-under" d={estimatePath} />
              <path className="film__estimate" d={estimatePath} />
            </g>

            <text className="film__label film__label--forecast" data-part="f-label" x={x(wide ? 4 * 60 : LABEL_FORECAST)}
              y={y(scale.lines.forecast.valueAt(wide ? 4 * 60 : LABEL_FORECAST) ?? 0) - 12} textAnchor="middle">
              {t(scale.hindsight ? 'series.analysis' : 'series.forecast')}
            </text>
            <text className="film__label film__label--estimate" data-part="e-label"
              x={wide ? x(LABEL_ESTIMATE) : x(6 * 60)}
              y={wide
                ? y(scale.lines.low.valueAt(LABEL_ESTIMATE) ?? 0) + 20
                : y(scale.lines.high.valueAt(6 * 60) ?? scale.lines.estimate.valueAt(6 * 60) ?? 0) - 10}
              textAnchor={wide ? 'middle' : 'start'}>
              {t('readout.estimate')}
            </text>

            <g className="film__call" data-part="call" opacity="0">
              <line x1={x(callAt)} x2={x(callAt)} y1={y(scale.lines.estimate.valueAt(callAt) ?? 0) + 8} y2={box.danger - 2} />
            </g>

            {station && (
              <g className="film__caliper" data-part="caliper" opacity="0">
                <line x1={x(station.minutes)} x2={x(station.minutes)} y1={y(forecastLow) + 6} y2={y(station.value) - 9} />
                <line x1={x(station.minutes) - 5} x2={x(station.minutes) + 5} y1={y(forecastLow) + 6} y2={y(forecastLow) + 6} />
                <line x1={x(station.minutes) - 5} x2={x(station.minutes) + 5} y1={y(station.value) - 9} y2={y(station.value) - 9} />
                <text x={x(station.minutes) - 12} y={y(forecastLow - 2.2)} textAnchor="end" className="film__caliper-words">
                  <tspan className="film__caliper-figure">{`${degrees(gapDegrees)}°C`}</tspan>
                  <tspan x={x(station.minutes) - 12} dy="1.35em">{t('film.gapmark')}</tspan>
                </text>
              </g>
            )}

            <g className="film__cursor" data-part="cursor" opacity="0">
              <line x1="0" x2="0" y1={box.top - 22} y2={box.soil} />
              <text className="film__cursor-time" data-part="cursor-time" x="0" y={box.top - 30} textAnchor="middle" />
              <circle className="film__dot film__dot--forecast" data-part="f-dot" cx="0" cy="0" r="3.5" />
              <circle className="film__dot film__dot--estimate" data-part="e-dot" cx="0" cy="0" r="4" />
              <text className="film__value film__value--forecast" data-part="f-value" x="9" y="0" />
              <text className="film__value film__value--estimate" data-part="e-value" x="9" y="0" />
            </g>

            {station && (
              <g className="film__station" data-part="station" opacity="0"
                transform={`translate(${x(station.minutes)} ${y(station.value)})`}>
                <circle r="11" className="film__station-ring" />
                <circle r="4.5" />
                <text x={flipStation ? -18 : 18} y="7" textAnchor={flipStation ? 'end' : 'start'} className="film__station-figure">
                  {`${degrees(station.value)}°C`}
                </text>
              </g>
            )}
          </svg>
        </div>

        <div className="film__hero" data-part="hero">
          {hero}
        </div>
        <p className="film__cue" data-part="cue" aria-hidden="true">
          {t('film.scroll')}
        </p>

        <div className="film__words">
          <ol className="film__beats" aria-label={t('film.beats')}>
            {BEATS.map(({ id }) => {
              const { when, text } = beatText(id)
              return (
                <li key={id} data-beat={id} className="film__beat">
                  <p className="film__when figures">{when}</p>
                  <p className="film__text">{text}</p>
                  {id === 'call' && voiceNote}
                  {id === 'graded' && (
                    <a className="film__replay" href={href.night(replay.id)}>{t('film.replay')}</a>
                  )}
                </li>
              )
            })}
          </ol>
        </div>

      </div>
    </section>
  )
}
