/* The temperatures, sewn onto the cloth in running stitch.
   Grey-blue thread: what the forecast said. Chalk-white thread: Pehra's estimate for the field,
   with a pale wash for its range. A saffron knot: what the thermometer read at dawn. */

import { useId } from 'react'
import type { ClothShown } from '../cloth/Cloth'
import { STITCH_DASH, stitchPath } from '../cloth/stitch'
import type { Point } from '../cloth/stitch'
import { MINUTES } from './geometry'
import type { NightGeometry } from './geometry'
import './threads.css'

type Props = {
  geo: NightGeometry
  shown: ClothShown
  minutes: number // where the needle stands
  sewnTo?: number // the threads are sewn up to this minute; the whole night by default
  dangerLabel: string
  stationLabel?: string | null
  needle?: boolean
}

export function Threads({ geo, shown, minutes, sewnTo = MINUTES, dangerLabel, stationLabel, needle = true }: Props) {
  const clipId = useId()
  const { width, height } = shown
  const px = (m: number) => geo.x(m) * width
  const py = (temperature: number) => geo.y(temperature) * height
  const place = (line: [number, number][]): Point[] => line.map(([m, value]) => [px(m), py(value)])

  const reference = geo.series.forecast.length ? geo.series.forecast : geo.series.analysis
  const estimate = place(geo.series.estimate)
  const high = stitchPath(place(geo.series.high))
  const low = stitchPath(place(geo.series.low).reverse())
  const wash = high && low ? `${high}L${low.slice(1)}Z` : ''

  const now = geo.at(minutes)
  const nowX = px(minutes)
  const fieldY = geo.fieldTop * height
  const station = geo.stationAt
  const dawnHasCome = station !== null && minutes >= station.minutes - 1
  const labelLeft = station !== null && px(station.minutes) > width * 0.7

  return (
    <svg className="threads" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width={px(sewnTo)} height={height} />
        </clipPath>
      </defs>

      <text className="threads__danger" x={width - 8} y={fieldY - 7} textAnchor="end">
        {dangerLabel}
      </text>

      <g clipPath={`url(#${clipId})`}>
        {wash && <path className="threads__wash" d={wash} />}
        {[
          { name: 'forecast', d: stitchPath(place(reference)) },
          { name: 'estimate', d: stitchPath(estimate) },
        ].map((thread) => (
          <g key={thread.name}>
            <path className="threads__furrow" d={thread.d} />
            <path className="threads__shade" d={thread.d} strokeDasharray={STITCH_DASH} transform="translate(0.8 1.8)" />
            <path className={`threads__stitch threads__stitch--${thread.name}`} d={thread.d} strokeDasharray={STITCH_DASH} />
          </g>
        ))}
      </g>

      {needle && (
        <g className="threads__needle">
          <line x1={nowX} y1={30} x2={nowX} y2={height - 6} />
          {(now.forecast ?? now.analysis) !== null && (
            <circle className="threads__eye threads__eye--forecast" cx={nowX} cy={py((now.forecast ?? now.analysis)!)} r="5" />
          )}
          {now.estimate !== null && (
            <circle className="threads__eye threads__eye--estimate" cx={nowX} cy={py(now.estimate)} r="6" />
          )}
        </g>
      )}

      {station && dawnHasCome && (
        <g className="threads__knot" transform={`translate(${px(station.minutes)} ${py(station.value)})`}>
          <path d="M-3 4c-4 6-9 7-13 6M3 4c3 7 2 12-2 15" />
          <circle r="7.5" />
          <circle className="threads__knot-heart" r="2.6" />
          {stationLabel && (
            <text x={labelLeft ? -13 : 13} y="-9" textAnchor={labelLeft ? 'end' : 'start'}>
              {stationLabel}
            </text>
          )}
        </g>
      )}
    </svg>
  )
}
