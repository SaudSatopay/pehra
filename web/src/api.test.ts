import { expect, test, vi } from 'vitest'
import { ApiError, httpApi } from './api'

function reply(status: number, body: unknown) {
  return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))
}

test('a farmer’s page is asked for by its link, with nothing else attached', async () => {
  const fetcher = vi.fn(() => reply(200, { role: 'farmer' }))
  await httpApi('https://api.example/', fetcher).tonight('a/b c')
  expect(fetcher).toHaveBeenCalledWith('https://api.example/tonight/a%2Fb%20c', expect.objectContaining({ method: 'GET' }))
  const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
  expect(new Headers(init.headers).has('x-pehra-helper')).toBe(false)
})

test('answers are posted as JSON', async () => {
  const fetcher = vi.fn(() => reply(200, { answer: 'done', already: false }))
  const api = httpApi('https://api.example', fetcher)
  await api.confirm('tok', 'done')
  await api.morning('tok', true)
  const calls = fetcher.mock.calls as unknown as [string, RequestInit][]
  expect(calls[0][0]).toBe('https://api.example/tonight/tok/confirm')
  expect(JSON.parse(String(calls[0][1].body))).toEqual({ answer: 'done' })
  expect(calls[1][0]).toBe('https://api.example/tonight/tok/morning')
  expect(JSON.parse(String(calls[1][1].body))).toEqual({ frost: true })
})

test('the helper’s key travels in a header, never in the address', async () => {
  const fetcher = vi.fn(() => reply(200, { evening: '2026-12-13', groups: {}, scoreboard: {} }))
  const api = httpApi('https://api.example', fetcher)
  await api.register('secret-key', '2026-12-13')
  await api.register(null)
  const calls = fetcher.mock.calls as unknown as [string, RequestInit][]
  expect(calls[0][0]).toBe('https://api.example/register?evening=2026-12-13')
  expect(new Headers(calls[0][1].headers).get('x-pehra-helper')).toBe('secret-key')
  expect(calls[1][0]).toBe('https://api.example/register/public')
  expect(calls.every(([url]) => !url.includes('secret-key'))).toBe(true)
})

test('each failure is named for what the page should say', async () => {
  const fails = (fetcher: () => Promise<Response>) =>
    httpApi('https://api.example', fetcher).tonight('t').then(() => 'no error', (e: ApiError) => e.reason)
  expect(await fails(() => reply(404, { error: 'not found' }))).toBe('not_found')
  expect(await fails(() => reply(401, { error: 'key' }))).toBe('no_key')
  expect(await fails(() => reply(409, { error: 'nothing to confirm tonight' }))).toBe('refused')
  expect(await fails(() => reply(502, { message: 'Internal Server Error' }))).toBe('offline')
  expect(await fails(() => Promise.reject(new TypeError('Failed to fetch')))).toBe('offline')
})

test('a site with no API address says so instead of calling anywhere', async () => {
  const fetcher = vi.fn()
  const api = httpApi('', fetcher)
  expect(api.connected).toBe(false)
  await expect(api.tonight('t')).rejects.toMatchObject({ reason: 'not_connected' })
  expect(fetcher).not.toHaveBeenCalled()
})

test('a request that hangs gives up as if there were no network', async () => {
  // On a stalled 2G link the page must fall back to the kept verdict, not wait for ever.
  const fetcher = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('gave up', 'AbortError')))
  }))
  const api = httpApi('https://api.example', fetcher as unknown as typeof fetch, 20)
  await expect(api.tonight('tok')).rejects.toEqual(new ApiError('offline'))
})
