import { PROOF } from '../data/replays'
import type { Counts, Outcome, ProofNight } from '../data/types'
import { degrees, longDate } from '../i18n/format'
import { useLang } from '../i18n/lang'
import type { Key } from '../i18n/strings'
import { Spread } from './Spread'
import './proof.css'

const OUTCOMES: Outcome[] = ['hit', 'heads_up_frost', 'miss', 'false_alarm', 'heads_up_clear', 'correct_quiet']
const WRONG: Outcome[] = ['false_alarm', 'miss', 'heads_up_frost']
const GOOD: Outcome[] = ['hit', 'correct_quiet']
const LIMITS: Key[] = [
  'fog.limit', 'proof.limit.2', 'proof.limit.3', 'proof.limit.4',
  'proof.limit.5', 'proof.limit.6', 'proof.limit.7', 'proof.limit.8',
]

const tone = (outcome: Outcome) => (GOOD.includes(outcome) ? 'good' : WRONG.includes(outcome) ? 'bad' : 'plain')
const count = (counts: Counts, outcome: Outcome) => counts[outcome] ?? 0

export function Proof() {
  const { lang, t } = useLang()
  const { tally, method, memories, places, overshoot } = PROOF
  const reported = PROOF.reported_nights
  const firstRun = PROOF.first_run
  const everyNight = PROOF.every_night
  const lower = PROOF.second_thermometer_reads_lower_by
  const wrong = reported.nights.filter((night) => WRONG.includes(night.outcome))
  const everyWrong = everyNight.nights.filter((night) => WRONG.includes(night.outcome))
  const everyCalled = count(everyNight.counts, 'hit')
  const everyHeadsUp = count(everyNight.counts, 'heads_up_frost')
  const everyMissed = count(everyNight.counts, 'miss')
  const placeName = (id: string) => (lang === 'hi' ? places[id].name_hi : places[id].name_en)
  const reading = (night: ProofNight) => (
    <a href={night.source_url} rel="noreferrer">{`${degrees(night.station_min)}°C`}</a>
  )
  const wrongList = (nights: ProofNight[], label: string) => (
    <ul className="wrong" role="list" aria-label={label}>
      {nights.map((night) => (
        <li key={`${night.place_id}-${night.morning_of}`}>
          <strong>{t(`outcome.${night.outcome}`)}</strong>
          <span>{`${longDate(night.morning_of, lang)}, ${placeName(night.place_id)}`}</span>
          <span>
            {`${t('col.forecast')} ${degrees(night.forecast_min)}°C, ${t('proof.estimate', { t: degrees(night.estimate_mean) })}, ${t('col.station')} `}
            {reading(night)}
          </span>
        </li>
      ))}
    </ul>
  )
  const slots: Partial<Record<Key, Record<string, string | number>>> = {
    'fog.limit': { n: memories.fatehpur.n },
    'proof.limit.3': { n: lower.length, low: degrees(lower[0]), high: degrees(lower[lower.length - 1]) },
    'proof.limit.4': {
      date: longDate(overshoot.morning_of, lang),
      est: degrees(overshoot.estimate_mean),
      obs: degrees(overshoot.station_min),
    },
  }

  return (
    <article className="proof">
      <header className="proof__head">
        <h1>{t('proof.title')}</h1>
        <p className="proof__lede">{t('proof.generated')}</p>
      </header>

      <section className="proof__intro">
        <p>{t('proof.method')}</p>
        <p>{t('proof.frost_rule')}</p>
        <p>{t('proof.plain_rule')}</p>
        <p className="proof__result">
          {t('proof.result', {
            n: tally.nights, frost: tally.frost_nights, called: tally.pehra_called,
            headsup: tally.pehra_heads_up, missed: tally.pehra_missed, plain: tally.plain_called,
          })}
        </p>
        <p>
          {t('proof.result.false', {
            clear: tally.clear_nights, false: tally.false_alarms, first: count(firstRun.counts, 'false_alarm'),
          })}
        </p>
        <p>
          {t('proof.result.every', {
            frost: everyCalled + everyHeadsUp + everyMissed, called: everyCalled, headsup: everyHeadsUp,
            missed: everyMissed, plain: count(everyNight.baseline_counts, 'hit'),
          })}
        </p>
      </section>

      <section>
        <h2>{t('proof.part1')}</h2>
        <div className="scroll">
          <table className="counts" aria-label={t('proof.table.counts')}>
            <thead>
              <tr>
                <th scope="col">{t('col.outcome')}</th>
                <th scope="col">{t('col.count.pehra')}</th>
                <th scope="col">{t('col.count.first')}</th>
                <th scope="col">{t('col.count.plain')}</th>
              </tr>
            </thead>
            <tbody>
              {OUTCOMES.map((outcome) => (
                <tr key={outcome}>
                  <th scope="row" className={`mark mark--${tone(outcome)}`}>{t(`outcome.${outcome}`)}</th>
                  <td>{count(reported.counts, outcome)}</td>
                  <td>{count(firstRun.counts, outcome)}</td>
                  <td>{count(reported.baseline_counts, outcome)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3>{t('proof.chart.title')}</h3>
        <Spread nights={reported.nights} danger={method.danger_temperature_c} placeName={placeName} />

        <div className="scroll" tabIndex={0} role="group" aria-label={t('proof.table.reported')}>
          <table aria-label={t('proof.table.reported')}>
            <thead>
              <tr>
                <th scope="col">{t('col.morning')}</th>
                <th scope="col">{t('col.place')}</th>
                <th scope="col">{t('col.forecast')}</th>
                <th scope="col">{t('col.estimate')}</th>
                <th scope="col">{t('col.station')}</th>
                <th scope="col">{t('col.pehra')}</th>
                <th scope="col">{t('col.result')}</th>
                <th scope="col">{t('col.plain')}</th>
              </tr>
            </thead>
            <tbody>
              {reported.nights.map((night) => (
                <tr key={`${night.place_id}-${night.morning_of}`}>
                  <th scope="row">{longDate(night.morning_of, lang)}</th>
                  <td>
                    {placeName(night.place_id)}
                    {night.learning && <small>{t('proof.learning')}</small>}
                  </td>
                  <td>{`${degrees(night.forecast_min)}°C`}</td>
                  <td>{`${degrees(night.estimate_mean)} ± ${degrees(night.estimate_sd)}°C`}</td>
                  <td>{reading(night)}</td>
                  <td>{t(`state.${night.state}`)}</td>
                  <td className={`mark mark--${tone(night.outcome)}`}>{t(`outcome.${night.outcome}`)}</td>
                  <td>{t(`state.${night.baseline_state}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="proof__note">{t('proof.learning.note')}</p>
      </section>

      <section>
        <h2>{t('proof.wrong')}</h2>
        {wrong.length === 0 ? <p>{t('proof.wrong.none')}</p> : wrongList(wrong, t('proof.wrong'))}
      </section>

      <section className="proof__fog">
        <h2>{t('fog.title')}</h2>
        <p>
          {t('fog.body', {
            date: longDate(firstRun.run_on, lang),
            first: count(firstRun.counts, 'false_alarm'),
            fog: firstRun.changed.length,
            low: degrees(firstRun.changed_error_range?.[0] ?? 0),
            high: degrees(firstRun.changed_error_range?.[1] ?? 0),
          })}
        </p>
        <p>
          {t('fog.after', { starts: method.fog_starts_rh, full: method.fog_full_rh })}
          {firstRun.frost_calls_unchanged && ` ${t('fog.same')}`}
        </p>
        <div className="scroll">
          <table aria-label={t('fog.table.changed')}>
            <thead>
              <tr>
                <th scope="col">{t('col.morning')}</th>
                <th scope="col">{t('col.forecast')}</th>
                <th scope="col">{t('col.station')}</th>
                <th scope="col">{t('col.first_run')}</th>
                <th scope="col">{t('fog.col.now')}</th>
              </tr>
            </thead>
            <tbody>
              {firstRun.changed.map((night) => (
                <tr key={night.morning_of}>
                  <th scope="row">{longDate(night.morning_of, lang)}</th>
                  <td>{`${degrees(night.forecast_min)}°C`}</td>
                  <td>{reading(night)}</td>
                  <td>{`${t(`state.${night.state}`)}, ${t('proof.estimate', { t: degrees(night.estimate_mean) })}`}</td>
                  <td>{`${t(`state.${night.state_now}`)}, ${t('proof.estimate', { t: degrees(night.estimate_now) })}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>{t('proof.part2')}</h2>
        <p>{t('proof.part2.body')}</p>
        <div className="scroll">
          <table className="counts" aria-label={t('proof.table.every')}>
            <thead>
              <tr>
                <th scope="col">{t('col.outcome')}</th>
                <th scope="col">{t('col.count.pehra')}</th>
                <th scope="col">{t('col.count.plain')}</th>
              </tr>
            </thead>
            <tbody>
              {OUTCOMES.map((outcome) => (
                <tr key={outcome}>
                  <th scope="row" className={`mark mark--${tone(outcome)}`}>{t(`outcome.${outcome}`)}</th>
                  <td>{count(everyNight.counts, outcome)}</td>
                  <td>{count(everyNight.baseline_counts, outcome)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="proof__note">{t('proof.nights.count', { n: everyNight.nights.length })}</p>
        {everyWrong.length > 0 && (
          <>
            <h3>{t('proof.wrong.every')}</h3>
            {wrongList(everyWrong, t('proof.wrong.every'))}
          </>
        )}
      </section>

      <section>
        <h2>{t('proof.part3')}</h2>
        {PROOF.live.nights.length === 0 ? (
          <p>{t('proof.part3.empty')}</p>
        ) : (
          <p>{t('proof.nights.count', { n: PROOF.live.nights.length })}</p>
        )}
      </section>

      <section>
        <h2>{t('proof.memory')}</h2>
        <p>{t('proof.memory.body')}</p>
        <div className="scroll">
          <table aria-label={t('proof.table.memory')}>
            <thead>
              <tr>
                <th scope="col">{t('col.place')}</th>
                <th scope="col">{t('col.clear_gap')}</th>
                <th scope="col">{t('col.nights')}</th>
                <th scope="col">{t('col.other_gap')}</th>
                <th scope="col">{t('col.nights')}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(memories).map(([id, memory]) => (
                <tr key={id}>
                  <th scope="row">{placeName(id)}</th>
                  <td>{`${degrees(memory.gap_clear_mean)} ± ${degrees(memory.gap_clear_sd)}°C`}</td>
                  <td>{memory.n}</td>
                  <td>{`${degrees(memory.gap_other_mean)} ± ${degrees(memory.gap_other_sd)}°C`}</td>
                  <td>{memory.n_other || t('col.borrowed')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>{t('proof.limits.title')}</h2>
        <ul className="proof__limits" role="list" aria-label={t('proof.limits.title')}>
          {LIMITS.map((key) => (
            <li key={key}>{t(key, slots[key])}</li>
          ))}
        </ul>
      </section>
    </article>
  )
}
