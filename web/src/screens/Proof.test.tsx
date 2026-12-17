import { render, screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { PROOF } from '../data/replays'
import { LangProvider } from '../i18n/lang'
import type { Lang } from '../i18n/strings'
import { Proof } from './Proof'

function show(lang: Lang = 'en') {
  return render(
    <LangProvider initial={lang}>
      <Proof />
    </LangProvider>,
  )
}

const WRONG = ['false_alarm', 'miss', 'heads_up_frost']

test('the result is stated with the counts from proof.json', () => {
  show()
  const { nights, frost_nights, pehra_called, pehra_heads_up, pehra_missed, plain_called } = PROOF.tally
  expect(screen.getByText(
    `Frost came on ${frost_nights} of the ${nights} nights. Pehra called ${pehra_called} of them, ` +
    `gave a heads-up on ${pehra_heads_up} and missed ${pehra_missed}. The plain forecast rule called ${plain_called}.`,
  )).toBeTruthy()
})

test('every reported night has a row, and its reading links to the source', () => {
  show()
  const table = screen.getByRole('table', { name: 'The reported cold nights of 2026, one row each' })
  const rows = within(table).getAllByRole('row').slice(1)
  expect(rows.length).toBe(PROOF.reported_nights.nights.length)
  PROOF.reported_nights.nights.forEach((night, i) => {
    const link = within(rows[i]).getByRole('link')
    expect(link.getAttribute('href')).toBe(night.source_url)
  })
})

test('the nights Pehra got wrong are listed, not hidden', () => {
  show()
  const wrong = PROOF.reported_nights.nights.filter((night) => WRONG.includes(night.outcome))
  expect(wrong.length).toBeGreaterThan(0)
  const list = screen.getByRole('list', { name: 'Nights Pehra got wrong' })
  expect(within(list).getAllByRole('listitem').length).toBe(wrong.length)
})

test('the first run stands beside the result, false alarms and all', () => {
  show()
  const counts = screen.getByRole('table', { name: 'How the nights were judged' })
  expect(within(counts).getByRole('columnheader', { name: 'First run' })).toBeTruthy()
  const row = within(counts).getByRole('row', { name: /Called\. No frost\./ })
  const cells = within(row).getAllByRole('cell').map((cell) => cell.textContent)
  expect(cells).toEqual([
    String(PROOF.reported_nights.counts.false_alarm ?? 0),
    String(PROOF.first_run.counts.false_alarm ?? 0),
    String(PROOF.reported_nights.baseline_counts.false_alarm ?? 0),
  ])
})

test('the fog rule is told as a rule written after the result', () => {
  show()
  expect(screen.getByRole('heading', { name: 'What the first run got wrong' })).toBeTruthy()
  expect(screen.getByText(/written after seeing these nights/)).toBeTruthy()
  expect(screen.getByText(/not an independent test/)).toBeTruthy()
  const changed = screen.getByRole('table', { name: 'Nights the fog rule changed' })
  expect(within(changed).getAllByRole('row').length).toBe(PROOF.first_run.changed.length + 1)
})

test('every place Pehra has learned from is in the memory table', () => {
  show()
  const table = screen.getByRole('table', { name: 'What each place has taught Pehra' })
  expect(within(table).getAllByRole('row').length).toBe(Object.keys(PROOF.memories).length + 1)
  expect(within(table).getByRole('rowheader', { name: 'Fatehpur, Sikar' })).toBeTruthy()
})

test('with no live nights yet, the page says so', () => {
  show()
  expect(PROOF.live.nights.length).toBe(0)
  expect(screen.getByText('None yet. This part fills in from farmers’ answers once the watch is running.')).toBeTruthy()
})

test('the limits of the proof are all listed', () => {
  show()
  const limits = screen.getByRole('list', { name: 'Limits of this proof' })
  expect(within(limits).getAllByRole('listitem').length).toBe(8)
})

test('the proof reads in Hindi when Hindi is chosen', () => {
  show('hi')
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('सबूत')
  expect(screen.getByRole('table', { name: '2026 की बताई गई ठंडी रातें, हर रात एक पंक्ति' })).toBeTruthy()
})

function everyNightTally() {
  const c = PROOF.every_night.counts
  const called = c.hit ?? 0, headsUp = c.heads_up_frost ?? 0, missed = c.miss ?? 0
  return { frost: called + headsUp + missed, called, headsUp, missed, plain: PROOF.every_night.baseline_counts.hit ?? 0 }
}

test('the result also gives the harder test, every night of one winter', () => {
  show()
  const { frost, called, headsUp, missed, plain } = everyNightTally()
  expect(screen.getByText(
    `Over every night of one mild winter at two stations, frost came on ${frost} nights. ` +
    `Pehra called ${called}, gave a heads-up on ${headsUp} and missed ${missed}. The plain forecast rule called ${plain}.`,
  )).toBeTruthy()
})

test('the every-night test lists its wrong nights too', () => {
  show()
  const wrong = PROOF.every_night.nights.filter((night) => WRONG.includes(night.outcome))
  const list = screen.getByRole('list', { name: 'Nights Pehra got wrong in the every-night test' })
  expect(within(list).getAllByRole('listitem').length).toBe(wrong.length)
})
