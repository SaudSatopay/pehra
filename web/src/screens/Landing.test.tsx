import { render, screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { FIRST_NIGHT, PROOF } from '../data/replays'
import { degrees } from '../i18n/format'
import { LangProvider } from '../i18n/lang'
import type { Lang } from '../i18n/strings'
import { Landing } from './Landing'

function show(lang: Lang = 'en') {
  return render(
    <LangProvider initial={lang}>
      <Landing />
    </LangProvider>,
  )
}

test('the headline numbers are the ones in proof.json', () => {
  show()
  const headline = screen.getByRole('heading', { level: 1 }).textContent!
  expect(headline).toContain(`${degrees(PROOF.headline.forecast_min)}°C`)
  expect(headline).toContain(`${degrees(PROOF.headline.station_min)}°C`)
})

test('there is one primary button, and it opens the headline night', () => {
  const { container } = show()
  const primary = container.querySelectorAll('.patch')
  expect(primary.length).toBe(1)
  expect(primary[0].getAttribute('href')).toBe(`#/night/${FIRST_NIGHT}`)
  expect(primary[0].textContent).toBe('Watch a real night')
})

test('the score shows one mark per frost night for Pehra and for the plain rule', () => {
  const { container } = show()
  const { frost_nights, pehra_called, pehra_heads_up, plain_called } = PROOF.tally
  const pehra = screen.getByRole('img', { name: `Pehra called ${pehra_called} of the ${frost_nights} frost nights` })
  const plain = screen.getByRole('img', { name: `A plain forecast rule called ${plain_called} of the ${frost_nights} frost nights` })
  expect(pehra.querySelectorAll('[data-mark]').length).toBe(frost_nights)
  expect(pehra.querySelectorAll('[data-mark="called"]').length).toBe(pehra_called)
  expect(pehra.querySelectorAll('[data-mark="heads-up"]').length).toBe(pehra_heads_up)
  expect(plain.querySelectorAll('[data-mark="called"]').length).toBe(plain_called)
  expect(plain.querySelectorAll('[data-mark="missed"]').length).toBe(frost_nights - plain_called)
  expect(container.textContent).toContain(`${pehra_called} of ${frost_nights}`)
  expect(container.textContent).toContain(`${plain_called} of ${frost_nights}`)
})

test('the false alarms are stated, with the first run beside them', () => {
  show()
  const facts = screen.getByRole('list', { name: 'Tested on nights it had never seen' })
  expect(within(facts).getByText(`False alarms on the ${PROOF.tally.clear_nights} nights without frost`)).toBeTruthy()
  expect(screen.getByText(new RegExp(`first run raised ${PROOF.first_run.counts.false_alarm} false alarms; ${PROOF.first_run.changed.length} of them were fog nights`))).toBeTruthy()
  expect(screen.getByText(/not an independent test/)).toBeTruthy()
})

test('all ten limits are on the page', () => {
  show()
  const limits = screen.getByRole('list', { name: 'What Pehra is not' })
  expect(within(limits).getAllByRole('listitem').length).toBe(10)
})

test('the three steps of the watch are an ordered list', () => {
  show()
  const steps = screen.getByRole('list', { name: 'How the watch works' })
  expect(steps.tagName).toBe('OL')
  expect(within(steps).getAllByRole('listitem').length).toBe(3)
  expect(steps.textContent).toContain(`${degrees(PROOF.memories.fatehpur.gap_clear_mean)}°C`)
})

test('the page reads in Hindi when Hindi is chosen', () => {
  show('hi')
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('थर्मामीटर')
  expect(screen.getByRole('link', { name: 'एक असली रात देखिए' })).toBeTruthy()
})
