/* Every reported night on one temperature scale, one row each: where the forecast put the
   low, where Pehra put it (give or take), and where the thermometer actually went. The
   2°C danger line runs down the whole column, so a reader sees at a glance which nights
   crossed it and whose guess was nearer. */

import type { ProofNight } from '../data/types'
import { degrees, shortDate } from '../i18n/format'
import { useLang } from '../i18n/lang'

const COLDEST = -8
const WARMEST = 16
const TICKS = [-5, 0, 5, 10, 15]
const at = (value: number) => `${(((value - COLDEST) / (WARMEST - COLDEST)) * 100).toFixed(2)}%`

type Props = { nights: ProofNight[]; danger: number; placeName: (id: string) => string }

export function Spread({ nights, danger, placeName }: Props) {
  const { lang, t } = useLang()
  const fell = nights.filter((night) => night.station_min < night.forecast_min).length
  const axis = (
    <div className="spread__axis" aria-hidden="true">
      <span />
      <div className="spread__track">
        {TICKS.map((tick) => (
          <span key={tick} style={{ left: at(tick) }}>{`${degrees(tick, 0)}°`}</span>
        ))}
      </div>
    </div>
  )

  return (
    <figure className="spread">
      <figcaption className="spread__key">
        <span className="spread__key-item">
          <i className="spread__forecast" />
          {t('col.forecast')}
        </span>
        <span className="spread__key-item">
          <i className="spread__range spread__range--key" />
          {t('proof.chart.range')}
        </span>
        <span className="spread__key-item">
          <i className="spread__station" />
          {t('col.station')}
        </span>
        <span className="spread__key-item">
          <i className="spread__line" />
          {t('film.danger', { t: degrees(danger, 0) })}
        </span>
      </figcaption>
      <div className="spread__body" role="img" aria-label={t('proof.chart.label')}>
        {axis}
        <div className="spread__rows">
          <div className="spread__row spread__overlay" aria-hidden="true">
            <span />
            <div className="spread__track">
              <i className="spread__line" style={{ left: at(danger) }} />
            </div>
          </div>
          {nights.map((night) => {
            const low = Math.min(night.forecast_min, night.station_min)
            const high = Math.max(night.forecast_min, night.station_min)
            return (
              <div key={`${night.place_id}-${night.morning_of}`} className="spread__row" aria-hidden="true">
                <span className="spread__when">
                  <b>{shortDate(night.morning_of, lang)}</b>
                  <small>{placeName(night.place_id)}</small>
                </span>
                <div className="spread__track">
                  <i className="spread__drop" style={{ left: at(low), right: `calc(100% - ${at(high)})` }} />
                  <i
                    className="spread__range"
                    style={{
                      left: at(night.estimate_mean - night.estimate_sd),
                      right: `calc(100% - ${at(night.estimate_mean + night.estimate_sd)})`,
                    }}
                  />
                  <i className="spread__mean" style={{ left: at(night.estimate_mean) }} />
                  <i className="spread__forecast" style={{ left: at(night.forecast_min) }} />
                  <i className="spread__station" style={{ left: at(night.station_min) }} />
                </div>
              </div>
            )
          })}
        </div>
        {axis}
      </div>
      <p className="proof__note">{t('proof.chart.drop', { n: fell, total: nights.length })}</p>
    </figure>
  )
}
