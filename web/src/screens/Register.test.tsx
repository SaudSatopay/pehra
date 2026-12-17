import { act, fireEvent, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { ApiError } from '../api'
import { REGISTER_REPLY, fakeApi, renderWith } from '../test/fakeApi'
import { Register } from './Register'

function open(helperKey: string | null = null, reply = REGISTER_REPLY) {
  const api = fakeApi({ register: vi.fn(async () => reply) })
  renderWith(<Register helperKey={helperKey} />, { api, lang: 'en' })
  return api
}

test('why shows the trace', async () => {
  open()
  const row = (await screen.findByText('Ramlal')).closest('li')!
  expect(within(row).queryByText('The forecast low is 7.9°C.')).toBeNull()
  fireEvent.click(within(row).getByRole('button', { name: 'Why?' }))
  expect(within(row).getByText('The forecast low is 7.9°C.')).toBeTruthy()
  expect(within(row).getByText('Chance 0.62 is above 0.50: call.')).toBeTruthy()
})

test('fields sit in their groups, and a farmer with no Telegram is flagged for a phone call', async () => {
  open()
  const noReply = await screen.findByRole('region', { name: 'Called, no reply yet' })
  const row = within(noReply).getByText('Ramlal').closest('li')!
  expect(within(row).getByText('Telegram not linked: phone the farmer')).toBeTruthy()
  expect(within(row).getByText('No one answered: phone them')).toBeTruthy()
  expect(within(screen.getByRole('region', { name: 'Quiet' })).getByText('Gurmeet')).toBeTruthy()
  expect(within(screen.getByRole('region', { name: 'Called and confirmed' })).getByText('None')).toBeTruthy()
})

test('the season board counts sent, opened and confirmed apart', async () => {
  open()
  const board = await screen.findByRole('table', { name: 'The season so far' })
  expect(within(board).getByText('Simulated farmer')).toBeTruthy()
  expect(within(board).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(
    expect.arrayContaining(['Sent on Telegram', 'Pages opened', 'Confirmed done']))
})

test('the public copy says what it leaves out and lists practice runs', async () => {
  const api = open(null, { ...REGISTER_REPLY, practice: [
    { started_at: '2026-12-17T19:02:11+05:30', night: 'fatehpur-2026-12-13', state: 'CALL', delivery: 'telegram',
      answer: 'done', neighbour_told: false, closed: true },
  ] })
  expect(await screen.findByText(/only simulated fields and practice runs/)).toBeTruthy()
  const practice = screen.getByRole('table', { name: 'Practice runs from /demo' })
  expect(within(practice).getAllByRole('row').length).toBe(2)
  expect(api.register).toHaveBeenCalledWith(null, undefined)
})

test('the helper’s register is asked for with the key, and moves night by night', async () => {
  const api = open('key-1')
  await screen.findByText('Ramlal')
  expect(api.register).toHaveBeenLastCalledWith('key-1', undefined)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Night before' }))
  })
  expect(api.register).toHaveBeenLastCalledWith('key-1', '2026-12-12')
})

test('a wrong helper link is told so', async () => {
  renderWith(<Register helperKey="bad" />, {
    api: fakeApi({ register: vi.fn(async () => { throw new ApiError('no_key') }) }), lang: 'en',
  })
  expect(await screen.findByText('This helper link is not valid. Ask the team for a new one.')).toBeTruthy()
})
