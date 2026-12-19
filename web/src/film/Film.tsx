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
import type { Mark, Rect } from './labels'
import { placeReading, spots, textRect, textWidth } from './labels'
import { frameFor, inkOf, nameLines, NIGHT_MINUTES, nightScale } from './scale'
import { skyAt } from './sky'
import './film.css'

const DECIDED = 30 // 4:30 PM
const GRADED = 16.5 * 60 // 8:30 AM
const SERIF = "'Tiro Devanagari Hindi', Georgia, serif"
// Where a reading may sit beside its dot: the forecast's above its line, the estimate's below.
const FORECAST_SPOTS = spots('above')
const ESTIMATE_SPOTS = spots('below')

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

/** The room a dot takes on the picture. Words may come close to a dot, not onto it. */
const around = (x: number, y: number, r: number): Mark => ({ x: x - r, y: y - r, w: 2 * r, h: 2 * r, gap: 2 })

export function Film({ replay, hero }: { replay: Replay; hero: ReactNode }) {
  const { lang, t } = useLang()
  const rootRef = useRef<HTMLElement>(null)
  const pictureRef = useRef<HTMLDivElement>(null)
  const frostRef = useRef<HTMLCanvasElement>(null)
  const [moving] = useState(wantsMotion)
  const [size, setSize] = useState<Size>({ width: 1280, height: 800 })
  // Words are placed by their measured width, so they are placed again once the fonts are in.
  const [fonts, setFonts] = useState(0)
  // The room the night's moments take over the picture: all of them, and each one.
  const [rooms, setRooms] = useState<{ all: Rect | null; beats: Record<string, Rect> }>({ all: null, beats: {} })

  useEffect(() => {
    let live = true
    document.fonts?.ready.then(() => live && setFonts((n) => n + 1))
    return () => {
      live = false
    }
  }, [])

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

  useLayoutEffect(() => {
    const picture = pictureRef.current
    const words = rootRef.current?.querySelector<HTMLElement>('.film__words')
    if (!moving || !picture || !words) return
    const origin = picture.getBoundingClientRect()
    const room = (el: Element): Rect => {
      const r = el.getBoundingClientRect()
      return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height }
    }
    const beats: Record<string, Rect> = {}
    for (const beat of words.querySelectorAll<HTMLElement>('[data-beat]')) {
      // Measured where it rests, not where it is sliding in from.
      const shift = beat.style.transform
      beat.style.transform = 'none'
      beats[beat.dataset.beat ?? ''] = room(beat)
      beat.style.transform = shift
    }
    setRooms({ all: room(words), beats })
  }, [size, lang, fonts, moving])

  // The chart begins below the night's words. On a phone they stand above it, so it starts
  // under them with room for the cursor's clock; on a wide screen they stand over its right
  // half, so it starts low enough for the lines to pass beneath them.
  const box = useMemo(() => {
    const plain = frameFor(size.width, size.height)
    const words = rooms.all
    if (!words) return plain
    const bottom = words.y + words.h
    if (size.width < 900) return { ...plain, top: Math.min(Math.max(plain.top, bottom + 56), plain.danger - size.height * 0.24) }
    const first = nightScale(replay, plain)
    const minuteAt = (px: number) => ((px - plain.left) / (plain.right - plain.left)) * NIGHT_MINUTES
    let highest = -Infinity
    for (let m = Math.max(0, minuteAt(words.x)); m <= Math.min(NIGHT_MINUTES, minuteAt(words.x + words.w)); m += 10) {
      for (const line of [first.lines.forecast, first.lines.high, first.lines.estimate]) {
        if (m >= line.domain[0] && m <= line.domain[1]) highest = Math.max(highest, line.valueAt(m) ?? -Infinity)
      }
    }
    const need = bottom + 22
    if (!Number.isFinite(highest) || highest <= first.threshold || first.y(highest) >= need) return plain
    const top = plain.danger - ((plain.danger - need) * (first.warmest - first.threshold)) / (highest - first.threshold)
    return { ...plain, top: Math.min(top, plain.danger - size.height * 0.34) }
  }, [size, rooms.all, replay])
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
  const ticks = useMemo(
    () => [0, 5, 10, 15, 20].filter((d) => d <= scale.warmest && y(d) <= box.soil - 4),
    [scale.warmest, y, box.soil],
  )
  const flipStation = station !== null && x(station.minutes) > box.width * 0.7
  const dangerText = t('film.danger', { t: degrees(threshold, 0) })
  const forecastName = t(scale.hindsight ? 'series.analysis' : 'series.forecast')
  const estimateName = t('readout.estimate')

  // Everything drawn on the picture, which every word keeps clear of; then the two lines named
  // where they can be read.
  const marks = useMemo(() => {
    const ink = inkOf(scale)
    // Other words keep well apart, so a reading is never read as part of them.
    ink.rect({ ...textRect(dangerText, box.left, box.danger - 9, 'start', 13, textWidth(dangerText, 13, 500)), gap: 14 })
    for (const d of ticks) ink.rect({ ...textRect(`${d}°`, box.right + 8, y(d) + 4, 'start', 12, textWidth(`${d}°`, 12, 500)), gap: 10 })
    const callTop = y(scale.lines.estimate.valueAt(callAt) ?? 0) + 8
    ink.rect({ x: x(callAt) - 1.5, y: callTop, w: 3, h: box.danger - 2 - callTop })
    const dawnMarks: Rect[] = []
    if (station) {
      const sx = x(station.minutes)
      const figure = `${degrees(station.value)}°C`
      const figureWidth = textWidth(figure, 26, 400, SERIF)
      dawnMarks.push(around(sx, y(station.value), 12))
      dawnMarks.push(textRect(figure, sx + (flipStation ? -18 : 18), y(station.value) + 7, flipStation ? 'end' : 'start', 26, figureWidth))
      dawnMarks.push({ x: sx - 6, y: y(forecastLow) + 5, w: 12, h: y(station.value) - 9 - (y(forecastLow) + 5) })
    }
    for (const mark of dawnMarks) ink.rect(mark)
    // On a wide screen the gap is written beside the caliper, in the middle of the clear room
    // between the forecast and Pehra's range.
    let caliperAt: number | null = null
    if (station && wide) {
      const sx = x(station.minutes)
      const gapFigure = `${degrees(gapDegrees)}°C`
      const words = t('film.gapmark')
      const width = Math.max(textWidth(gapFigure, 22, 400, SERIF), textWidth(words, 13, 400))
      const block = (baseline: number) => ({ x: sx - 12 - width, y: baseline - 17, w: width, h: 17 + 13 * 1.35 + 4 })
      let run: number[] = []
      let longest: number[] = []
      for (let baseline = y(forecastLow) + 8; baseline < y(station.value); baseline += 2) {
        if (ink.clear(block(baseline), 6)) run.push(baseline)
        else run = []
        if (run.length > longest.length) longest = run
      }
      caliperAt = longest.length ? longest[Math.floor(longest.length / 2)] : y(forecastLow - 2.2)
      dawnMarks.push(block(caliperAt))
      ink.rect(block(caliperAt))
    }
    const names = nameLines(scale, ink, {
      forecast: forecastName,
      estimate: estimateName,
      prefer: wide ? { forecast: 4 * 60, estimate: 4 * 60 } : { forecast: 10 * 60, estimate: 0 },
      estimateSide: wide ? 'below' : 'above',
      bounds: { x: 4, y: box.top - 16, w: box.right - 4, h: box.danger - 4 - (box.top - 16) },
    }, [rooms.all])
    const forecastLabel = names.forecast
    const estimateLabel = names.estimate
    return { ink, dawnMarks, forecastLabel, estimateLabel, caliperAt }
  }, [scale, box, x, y, ticks, dangerText, callAt, station, flipStation, forecastLow, wide, gapDegrees, t,
    forecastName, estimateName, rooms])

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
    // The lines are drawn on from just before their first point, so nothing of them shows early.
    const drawn = (share: number) => (share <= 0 ? '0' : (box.left - 4 + (box.right - box.left + 8) * share).toFixed(1))
    // A reading keeps clear of the lines, of the words over the picture and of every mark.
    const readingBounds = { x: 2, y: box.top - 24, w: box.width - 4, h: box.danger - 2 - (box.top - 24) }
    const named = [marks.forecastLabel?.rect ?? null, marks.estimateLabel?.rect ?? null]
    let lastFrost = -1
    let lastHour = -1

    /** Sets one reading beside its dot, or hides it when nowhere beside the dot is clear. */
    function setReading(label: SVGElement | null, text: string, dot: [number, number], spotsFor: typeof FORECAST_SPOTS,
      more: (Mark | null)[], own: string[] = []): Rect | null {
      if (!label) return null
      label.textContent = text
      const found = placeReading(text, dot, 13, textWidth(text, 13, 600), spotsFor, marks.ink, readingBounds, more, own)
      label.setAttribute('visibility', found ? 'visible' : 'hidden')
      if (!found) return null
      label.setAttribute('x', (found.x - dot[0]).toFixed(1))
      label.setAttribute('y', found.y.toFixed(1))
      label.setAttribute('text-anchor', found.anchor)
      return found.rect
    }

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
      forecastClip?.setAttribute('width', drawn(smooth(0.1, 0.2, p)))
      estimateClip?.setAttribute('width', drawn(smooth(0.26, 0.36, p)))
      danger?.setAttribute('opacity', smooth(0.27, 0.31, p).toFixed(3))

      // The hour: held at 4:30 PM while the evening's numbers are read, then the night runs.
      const minutes =
        p < 0.4 ? DECIDED
          : p < 0.53 ? DECIDED + (callAt - DECIDED) * smooth(0.395, 0.43, p)
            : p < 0.89 ? callAt + (dawn - callAt) * smooth(0.54, 0.77, p)
              : dawn + (GRADED - dawn) * smooth(0.9, 0.95, p)
      const cursorIn = smooth(0.37, 0.4, p)
      cursor?.setAttribute('opacity', cursorIn.toFixed(3))
      // A line's name steps aside while the cursor passes through it, leaving the readings room.
      const back = (rect: Rect | undefined) => {
        if (!rect) return 1
        const off = Math.max(rect.x - x(minutes), x(minutes) - (rect.x + rect.w), 0)
        return 1 - cursorIn * (1 - smooth(0, 16, off))
      }
      const fBack = back(marks.forecastLabel?.rect)
      const eBack = back(marks.estimateLabel?.rect)
      fLabel?.setAttribute('opacity', (smooth(0.17, 0.21, p) * fBack).toFixed(3))
      eLabel?.setAttribute('opacity', (smooth(0.32, 0.36, p) * eBack).toFixed(3))
      cursor?.setAttribute('transform', `translate(${x(minutes).toFixed(1)} 0)`)
      if (cursorTime) cursorTime.textContent = clock(scale.start + Math.round(minutes / 5) * 5 * 60000, lang)
      const cx = x(minutes)
      const fv = scale.lines.forecast.valueAt(minutes)
      const ev = scale.lines.estimate.valueAt(minutes)
      const fy = fv === null ? null : y(fv)
      const ey = ev === null ? null : y(ev)
      if (fy !== null) fDot?.setAttribute('cy', fy.toFixed(1))
      if (ey !== null) eDot?.setAttribute('cy', ey.toFixed(1))
      const stationOn = smooth(0.775, 0.8, p) > 0
      const beatsShown = beats.filter((beat) => beat.style.visibility !== 'hidden').map((beat) => rooms.beats[beat.dataset.beat ?? ''] ?? null)
      const more: (Mark | null)[] = [
        fBack > 0.5 ? named[0] : null,
        eBack > 0.5 ? named[1] : null,
        ...(stationOn ? marks.dawnMarks : []),
        fy === null ? null : around(cx, fy, 5),
        ey === null ? null : around(cx, ey, 6),
        { x: cx - 36, y: box.top - 42, w: 72, h: 16 }, // the cursor's clock
        ...beatsShown,
      ]
      const fRect = fv === null || fy === null ? null : setReading(fValue, `${degrees(fv)}°`, [cx, fy], FORECAST_SPOTS, more)
      // At the thermometer's minute its own reading speaks; the estimate's figure steps aside.
      const quiet = hasStation && Math.abs(minutes - dawn) < 45
      if (ev === null || ey === null || quiet) eValue?.setAttribute('visibility', 'hidden')
      else setReading(eValue, `${degrees(ev)}°`, [cx, ey], ESTIMATE_SPOTS, [...more, fRect], ['high', 'low'])
      // The cursor's clock gives way to the night's words where they meet.
      if (cursorTime) {
        const clockRoom = { x: cx - 36, y: box.top - 42, w: 72, h: 16 }
        const meets = beatsShown.some((room) => room !== null && room.x < clockRoom.x + clockRoom.w && room.x + room.w > clockRoom.x
          && room.y < clockRoom.y + clockRoom.h + 4 && room.y + room.h > clockRoom.y - 4)
        cursorTime.setAttribute('opacity', meets ? '0' : '1')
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
  }, [box, scale, frost, moving, lang, callAt, dawn, hasStation, frostFrom, x, y, marks, rooms])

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
              <text x={box.left} y={box.danger - 9}>{dangerText}</text>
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

            {marks.forecastLabel && (
              <text className="film__label film__label--forecast" data-part="f-label" opacity="0"
                x={marks.forecastLabel.x} y={marks.forecastLabel.y} textAnchor={marks.forecastLabel.anchor}>
                {forecastName}
              </text>
            )}
            {marks.estimateLabel && (
              <text className="film__label film__label--estimate" data-part="e-label" opacity="0"
                x={marks.estimateLabel.x} y={marks.estimateLabel.y} textAnchor={marks.estimateLabel.anchor}>
                {estimateName}
              </text>
            )}

            <g className="film__call" data-part="call" opacity="0">
              <line x1={x(callAt)} x2={x(callAt)} y1={y(scale.lines.estimate.valueAt(callAt) ?? 0) + 8} y2={box.danger - 2} />
            </g>

            {station && (
              <g className="film__caliper" data-part="caliper" opacity="0">
                <line x1={x(station.minutes)} x2={x(station.minutes)} y1={y(forecastLow) + 6} y2={y(station.value) - 9} />
                <line x1={x(station.minutes) - 5} x2={x(station.minutes) + 5} y1={y(forecastLow) + 6} y2={y(forecastLow) + 6} />
                <line x1={x(station.minutes) - 5} x2={x(station.minutes) + 5} y1={y(station.value) - 9} y2={y(station.value) - 9} />
                <text x={x(station.minutes) - 12} y={marks.caliperAt ?? y(forecastLow - 2.2)} textAnchor="end" className="film__caliper-words">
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
