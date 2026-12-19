/* One night as an instrument: the same sky, field and true-scale chart as the first page's
   film, held at whatever minute the reader chooses. The forecast and Pehra's estimate are
   drawn for the whole night; a needle marks the minute; frost grows on the seedlings as the
   estimate falls towards the danger line and melts as it climbs again after sunrise. */

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { Replay } from '../data/types'
import { clock, degrees, hourLabel } from '../i18n/format'
import { useLang } from '../i18n/lang'
import type { Field } from './field'
import { growField } from './field'
import { drawFrost, frostFor, growFrost } from './frost'
import type { Box, NightScale } from './scale'
import { frameFor, NIGHT_MINUTES, nightScale } from './scale'
import { skyAt } from './sky'
import './film.css'

const Seedlings = memo(function Seedlings({ field, box }: { field: Field; box: Box }) {
  return (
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
  )
})

/** The chart's fixed parts: grid, danger line, the two threads and the range. */
const Threads = memo(function Threads({ scale, dangerLabel, dangerFrom, dangerHidden, lang, names }: {
  scale: NightScale; dangerLabel: string; dangerFrom: number; dangerHidden: boolean; lang: 'en' | 'hi'
  names: { forecast: string; estimate: string }
}) {
  const { box, x, y, threshold } = scale
  const hours = [2, 5, 8, 11, 14, 17].map((h) => h * 60)
  const ticks = [-5, 0, 5, 10, 15, 20, 25].filter((d) => d <= scale.warmest && y(d) <= box.soil - 4 && y(d) >= box.top - 4)
  const low = Array.from({ length: 69 }, (_, i) => {
    const m = NIGHT_MINUTES * (1 - i / 68)
    return `L${x(m).toFixed(1)},${y(scale.lines.low.valueAt(m) ?? threshold).toFixed(1)}`
  }).join('')
  const high = scale.lines.high.path(x, y)
  const estimatePath = scale.lines.estimate.path(x, y)
  const labelAt = 8 * 60
  return (
    <>
      <g className="film__grid">
        {ticks.map((d) => (
          <g key={d}>
            <line x1={box.left} x2={box.right} y1={y(d)} y2={y(d)} className="film__gridline" />
            <text x={box.right + 8} y={y(d) + 4} className="film__tick">{`${degrees(d, 0)}°`}</text>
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
      <g className="film__danger">
        <line x1={0} x2={box.width} y1={box.danger} y2={box.danger} />
        <text x={Math.max(box.left, dangerFrom)} y={box.danger + 16} opacity={dangerHidden ? 0 : 1}>{dangerLabel}</text>
      </g>
      {high && <path className="film__band" d={`${high}${low}Z`} />}
      <path className="film__forecast" d={scale.lines.forecast.path(x, y)} />
      <path className="film__estimate-under" d={estimatePath} />
      <path className="film__estimate" d={estimatePath} />
      <text className="film__label film__label--forecast" x={x(10 * 60)}
        y={y(scale.lines.forecast.valueAt(10 * 60) ?? 0) - 12} textAnchor="middle">
        {names.forecast}
      </text>
      <text className="film__label film__label--estimate" x={x(labelAt)}
        y={y(scale.lines.low.valueAt(labelAt) ?? 0) + 20} textAnchor="middle">
        {names.estimate}
      </text>
    </>
  )
})

type Props = {
  replay: Replay
  minutes: number
  label: string
  dangerLabel: string
  names: { forecast: string; estimate: string }
  /** Where the danger line's words begin, in minutes of the night (after the call marker). */
  dangerAfter?: number
  className?: string
  /** Things laid over the picture, placed with its scale (the call marker, the dawn stamp). */
  children?: (scale: NightScale) => ReactNode
}

export function Instrument({ replay, minutes, label, dangerLabel, names, dangerAfter, className, children }: Props) {
  const { lang } = useLang()
  const frameRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 760, height: 520 })

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setSize({ width: Math.round(width), height: Math.round(height) })
    })
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  const box = useMemo(() => frameFor(size.width, size.height, 'instrument'), [size])
  const scale = useMemo(() => nightScale(replay, box), [replay, box])
  const seed = replay.evening.length + Number(replay.evening.slice(-2)) * 31
  const field = useMemo(() => growField(box, seed, size.width >= 700), [box, seed, size.width])
  const frost = useMemo(() => growFrost(field.seeds, seed + 7), [field, seed])
  const { x, y, station, threshold } = scale

  const estimate = scale.lines.estimate.valueAt(minutes)
  const reference = scale.lines.forecast.valueAt(minutes)
  const grown = frostFor(estimate, threshold)
  const hour = 16 + minutes / 60
  const [top, mid, low] = skyAt(hour)
  const dawnCome = station !== null && minutes >= station.minutes - 1
  const flip = x(minutes) > box.width * 0.82
  const flipStation = station !== null && x(station.minutes) > box.width * 0.7
  // Where the danger line's words would run under the thermometer's figure, the figure wins.
  const dangerFrom = dangerAfter === undefined ? 0 : x(dangerAfter) + 26
  const dangerHidden =
    dawnCome && flipStation && station !== null && Math.max(box.left, dangerFrom) + dangerLabel.length * 6.6 > x(station.minutes) - 96

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    if (canvas.width !== Math.round(box.width * ratio)) {
      canvas.width = Math.round(box.width * ratio)
      canvas.height = Math.round(box.height * ratio)
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    drawFrost(ctx, frost, grown * 1.02, box.width, box.height)
  }, [frost, grown, box])

  return (
    <div ref={frameRef} className={['instrument', className].filter(Boolean).join(' ')}>
      <div className="film__sky" style={{ '--sky-top': top, '--sky-mid': mid, '--sky-low': low } as CSSProperties} />
      <div className="instrument__rime" style={{ '--rime': grown.toFixed(3) } as CSSProperties}>
        <Seedlings field={field} box={box} />
      </div>
      <canvas ref={canvasRef} className="film__frost" aria-hidden="true" />
      <svg
        className="film__chart"
        viewBox={`0 0 ${box.width} ${box.height}`}
        role="img"
        aria-label={label}
        data-hour={(hour % 24).toFixed(2)}
        data-frost={grown.toFixed(2)}
      >
        <Threads scale={scale} dangerLabel={dangerLabel} dangerFrom={dangerFrom} dangerHidden={dangerHidden} lang={lang} names={names} />

        {station && dawnCome && (
          <g className="film__station" transform={`translate(${x(station.minutes)} ${y(station.value)})`}>
            <circle r="11" className="film__station-ring" />
            <circle r="4.5" />
            <text x={flipStation ? -18 : 18} y="7" textAnchor={flipStation ? 'end' : 'start'} className="film__station-figure">
              {`${degrees(station.value)}°C`}
            </text>
          </g>
        )}

        <g className="film__cursor" transform={`translate(${x(minutes).toFixed(1)} 0)`}>
          <line x1="0" x2="0" y1={box.top - 22} y2={box.soil} />
          <text className="film__cursor-time" x="0" y={box.top - 30} textAnchor={flip ? 'end' : x(minutes) < 40 ? 'start' : 'middle'}>
            {clock(scale.start + Math.round(minutes / 5) * 5 * 60000, lang)}
          </text>
          {reference !== null && <circle className="film__dot film__dot--forecast" cx="0" cy={y(reference)} r="3.5" />}
          {estimate !== null && <circle className="film__dot film__dot--estimate" cx="0" cy={y(estimate)} r="4" />}
        </g>
      </svg>
      {children?.(scale)}
    </div>
  )
}
