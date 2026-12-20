/* The register: one night's fields in five groups, each with its reason, and the season
   so far. The helper's copy needs the helper's key; the public copy shows only simulated
   fields and practice runs, so a visitor sees the watch working without seeing anyone. */

import { useEffect, useState } from 'react'
import { ApiError, useApi } from '../api'
import type { Group, Reason, RegisterReply, RegisterRow } from '../api'
import { clock, longDate } from '../i18n/format'
import { useLang } from '../i18n/lang'
import type { Key } from '../i18n/strings'
import { Picture } from '../pictures/Mandana'
import './register.css'

const GROUPS: Group[] = ['no_reply', 'confirmed', 'heads_up', 'quiet', 'no_data']
const BOARD = ['nights', 'calls', 'heads_up', 'sent', 'opened', 'confirmed', 'neighbour_told'] as const
const FAILED: Record<Reason, Key> = {
  no_key: 'register.no_key',
  not_found: 'register.offline',
  refused: 'register.offline',
  offline: 'register.offline',
  not_connected: 'register.not_connected',
}

type Loaded = { key: string; reply: RegisterReply } | { key: string; failed: Reason }

function dayBefore(iso: string, days: number): string {
  const day = new Date(`${iso}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

export function Register({ helperKey }: { helperKey: string | null }) {
  const api = useApi()
  const { lang, t } = useLang()
  const [evening, setEvening] = useState<string | undefined>(undefined)
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const key = `${helperKey ?? ''}|${evening ?? ''}|${attempt}`

  useEffect(() => {
    let live = true
    api.register(helperKey, evening).then(
      (reply) => live && setLoaded({ key, reply }),
      (error: unknown) => live && setLoaded({ key, failed: error instanceof ApiError ? error.reason : 'offline' }),
    )
    return () => {
      live = false
    }
  }, [api, helperKey, evening, key])

  const current = loaded && 'reply' in loaded ? loaded.reply : null
  const shown = loaded?.key === key ? loaded : null

  return (
    <article className="register">
      <header className="register__head">
        <h1>{t('register.title')}</h1>
        <p className="register__note">{t(helperKey ? 'register.helper' : 'register.public')}</p>
        {current && (
          <nav className="register__nights">
            <button type="button" onClick={() => setEvening(dayBefore(current.evening, -1))}>
              {t('register.prev')}
            </button>
            <p>{t('register.evening', { date: longDate(current.evening, lang) })}</p>
            <button type="button" onClick={() => setEvening(dayBefore(current.evening, 1))}>
              {t('register.next')}
            </button>
          </nav>
        )}
      </header>

      {!shown && <p className="register__note">{t('register.loading')}</p>}
      {shown && 'failed' in shown && (
        <div className="register__problem" role="alert">
          <p>{t(FAILED[shown.failed])}</p>
          {shown.failed !== 'no_key' && shown.failed !== 'not_connected' && (
            <button type="button" onClick={() => setAttempt((n) => n + 1)}>
              {t('farmer.retry')}
            </button>
          )}
        </div>
      )}
      {shown && 'reply' in shown && <Body reply={shown.reply} helper={Boolean(helperKey)} />}
    </article>
  )
}

function Body({ reply, helper }: { reply: RegisterReply; helper: boolean }) {
  const { lang, t } = useLang()
  const labels = Object.entries(reply.scoreboard)
  return (
    <>
      <table className="board">
        <caption>{t('register.season')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('register.board.label')}</th>
            {BOARD.map((column) => (
              <th key={column} scope="col">
                {t(`register.board.${column}` as Key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.length === 0 ? (
            <tr>
              <td colSpan={BOARD.length + 1}>{t('register.board.empty')}</td>
            </tr>
          ) : (
            labels.map(([label, board]) => (
              <tr key={label}>
                <th scope="row">{t(`label.${label}` as Key)}</th>
                {BOARD.map((column) => (
                  <td key={column}>
                    <CellKey>{t(`register.board.${column}` as Key)}</CellKey>
                    {board[column]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>

      {GROUPS.map((group) => (
        <section key={group} className={`group group--${group}`} aria-labelledby={`group-${group}`}>
          <h2>
            <span id={`group-${group}`}>{t(`register.group.${group}` as Key)}</span>
            <span className="group__count">{reply.groups[group]?.length ?? 0}</span>
          </h2>
          {(reply.groups[group] ?? []).length === 0 ? (
            <p className="register__note">{t('register.empty')}</p>
          ) : (
            <ul className="rows">
              {reply.groups[group].map((row) => (
                <Row key={row.id} row={row} helper={helper} />
              ))}
            </ul>
          )}
        </section>
      ))}

      {reply.practice && (
        <table className="board board--practice">
          <caption>{t('register.practice')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('register.col.started')}</th>
              <th scope="col">{t('register.col.state')}</th>
              <th scope="col">{t('register.col.answer')}</th>
              <th scope="col">{t('register.col.neighbour')}</th>
              <th scope="col">{t('register.col.closed')}</th>
            </tr>
          </thead>
          <tbody>
            {reply.practice.length === 0 ? (
              <tr>
                <td colSpan={5}>{t('register.practice.none')}</td>
              </tr>
            ) : (
              reply.practice.map((run) => (
                <tr key={run.started_at + run.night}>
                  <td>{clock(run.started_at, lang)}</td>
                  <td>
                    <CellKey>{t('register.col.state')}</CellKey>
                    {t(`state.${run.state}` as Key)}
                  </td>
                  <td>
                    <CellKey>{t('register.col.answer')}</CellKey>
                    {run.answer ? t(`register.answer.${run.answer}` as Key) : '–'}
                  </td>
                  <td>
                    <CellKey>{t('register.col.neighbour')}</CellKey>
                    {t(run.neighbour_told ? 'register.yes' : 'register.no')}
                  </td>
                  <td>
                    <CellKey>{t('register.col.closed')}</CellKey>
                    {t(run.closed ? 'register.yes' : 'register.no')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      )}
    </>
  )
}

/** A column's name repeated inside its cell, shown only where a phone stacks the row into an
    entry. Screen readers already hear the column's header, so they skip it. */
function CellKey({ children }: { children: string }) {
  return (
    <span className="board__key" aria-hidden="true">
      {children}
    </span>
  )
}

function Row({ row, helper }: { row: RegisterRow; helper: boolean }) {
  const { lang, t } = useLang()
  const [open, setOpen] = useState(false)
  const id = `why-${row.id}`
  const flags: { key: Key; urgent?: boolean }[] = []
  if (!row.linked) flags.push({ key: 'register.not_linked', urgent: row.state === 'CALL' })
  if (row.needs_helper) flags.push({ key: 'register.needs_helper', urgent: true })
  if (row.delivery === 'telegram' || row.delivery === 'page_only' || row.delivery === 'failed') {
    flags.push({ key: `register.delivery.${row.delivery}` as Key, urgent: row.delivery === 'failed' })
  }
  if (row.answer) flags.push({ key: `register.answer.${row.answer}` as Key })
  if (row.reminded) flags.push({ key: 'register.reminded' })
  if (row.neighbour_told) flags.push({ key: 'register.neighbour_told' })

  return (
    <li className="row" data-state={row.state ?? 'none'}>
      <div className="row__who">
        <Picture name={row.crop} size={36} />
        <div>
          <p className="row__name">{lang === 'hi' ? row.name : row.name_en || row.name}</p>
          <p className="row__meta">
            {t(`crop.${row.crop}` as Key)}
            <span className="row__label">{t(`label.${row.label}` as Key)}</span>
            {row.learning && <span className="row__label">{t('register.learning')}</span>}
          </p>
        </div>
      </div>
      <div className="row__verdict">
        {row.state && <p className="row__state">{t(`state.${row.state}` as Key)}</p>}
        <p className="row__numbers">
          {row.low !== null && <span>{t('register.low', { t: row.low })}</span>}
          {row.probability !== null && (
            <span>{t('register.chance', { p: Math.round(row.probability * 10) })}</span>
          )}
        </p>
        {row.outcome && <p className="row__outcome">{t(`outcome.${row.outcome}` as Key)}</p>}
      </div>
      {flags.length > 0 && (
        <ul className="row__flags">
          {flags.map((flag) => (
            <li key={flag.key} data-urgent={flag.urgent ? 'true' : undefined}>
              {t(flag.key)}
            </li>
          ))}
        </ul>
      )}
      <div className="row__actions">
        {row.why.length > 0 && (
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((was) => !was)}>
            {t('register.why')}
          </button>
        )}
        {helper && row.page && (
          <a href={row.page} className="row__page">
            {t('register.open_page')}
          </a>
        )}
      </div>
      {open && (
        <ol className="row__why" id={id}>
          {row.why.map((line) => (
            <li key={line.rule + line.en}>{lang === 'hi' ? line.hi : line.en}</li>
          ))}
        </ol>
      )}
    </li>
  )
}
