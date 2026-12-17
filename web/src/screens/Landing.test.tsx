import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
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

afterEach(() => {
  vi.unstubAllEnvs()
})

const AWS = [
  'Amazon EventBridge Scheduler',
  'AWS Lambda',
  'Amazon S3',
  'Amazon DynamoDB',
  'AWS Step Functions',
  'Amazon Polly',
  'Amazon API Gateway',
  'AWS Amplify Hosting',
  'AWS Secrets Manager',
  'AWS CDK',
]

test('the AWS section appears only on a site that talks to a deployed stack', () => {
  vi.stubEnv('VITE_PEHRA_API', 'http://localhost:8787')
  show()
  expect(screen.queryByRole('region', { name: 'The night watch, on AWS' })).toBeNull()
  cleanup()

  vi.stubEnv('VITE_PEHRA_API', 'https://abc123.execute-api.ap-south-1.amazonaws.com')
  show()
  const section = screen.getByRole('region', { name: 'The night watch, on AWS' })
  for (const service of AWS) expect(within(section).getAllByText(service).length, service).toBeGreaterThan(0)
  expect(within(section).getAllByRole('listitem').length).toBeGreaterThanOrEqual(4)
})

test('the AWS section reads in Hindi, with the services under their own names', () => {
  vi.stubEnv('VITE_PEHRA_API', 'https://abc123.execute-api.ap-south-1.amazonaws.com')
  show('hi')
  const section = screen.getByRole('region', { name: 'AWS पर रात का पहरा' })
  expect(within(section).getAllByText('AWS Step Functions').length).toBeGreaterThan(0)
  expect(within(section).getByText('सुबह 8:30')).toBeTruthy()
})

test('the score also says how Pehra did on every night of one winter', () => {
  show()
  const c = PROOF.every_night.counts
  const frost = (c.hit ?? 0) + (c.heads_up_frost ?? 0) + (c.miss ?? 0)
  expect(screen.getByText(
    `On every night of one mild winter at two stations, frost came ${frost} times: Pehra called ` +
    `${c.hit ?? 0}, gave a heads-up on ${c.heads_up_frost ?? 0} and missed ${c.miss ?? 0}. ` +
    `The plain rule called ${PROOF.every_night.baseline_counts.hit ?? 0}.`,
  )).toBeTruthy()
})
