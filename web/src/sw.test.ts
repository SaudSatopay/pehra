import { expect, test, vi } from 'vitest'
import { cachesToClear, keepClip, openPage, routeFor } from './sw'
import type { WorkerDeps } from './sw'

const site = 'https://main.example.amplifyapp.com'

test('opening any page of the site tries the network, then the copy kept on the phone', () => {
  expect(routeFor(new URL(`${site}/`), 'navigate', site)).toBe('network-first')
  expect(routeFor(new URL(`${site}/index.html`), 'navigate', site)).toBe('network-first')
})

test('the built code and fonts come from the phone once kept', () => {
  expect(routeFor(new URL(`${site}/assets/Tonight-DG-lJS4E.js`), 'cors', site)).toBe('kept-first')
  expect(routeFor(new URL(`${site}/assets/anek-devanagari.woff2`), 'cors', site)).toBe('kept-first')
})

test('a spoken label is kept the first time it plays', () => {
  expect(routeFor(new URL(`${site}/audio/labels/farmer.stamp.done.mp3`), 'no-cors', site)).toBe('clip')
})

test('the API and the voice notes are never answered from a stale copy', () => {
  expect(routeFor(new URL('https://abc.execute-api.ap-south-1.amazonaws.com/tonight/tok'), 'cors', site)).toBe('network')
  expect(routeFor(new URL('https://bucket.s3.amazonaws.com/voice/x.mp3?X-Amz-Signature=1'), 'no-cors', site)).toBe('network')
})

/** A phone's cache store and network, as the worker sees them. */
function phone(answer: (request: Request) => Promise<Response>) {
  const stores = new Map<string, Map<string, Response>>()
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map())
    const store = stores.get(name)!
    return {
      put: async (key: RequestInfo, response: Response) => void store.set(typeof key === 'string' ? key : key.url, response),
      match: async (key: RequestInfo) => store.get(typeof key === 'string' ? key : key.url)?.clone(),
    }
  }
  const fetched: Request[] = []
  const deps: WorkerDeps = {
    open,
    match: async (key) => {
      for (const store of stores.values()) {
        const found = store.get(typeof key === 'string' ? key : key.url)
        if (found) return found.clone()
      }
      return undefined
    },
    fetch: vi.fn(async (request: Request) => {
      fetched.push(request)
      return answer(request)
    }),
    wait: () => Promise.resolve(),
  }
  return { deps, stores, fetched }
}

const clip = `${site}/audio/labels/farmer.stamp.done.mp3`

test('a clip the phone asks for in pieces is kept whole', async () => {
  // Chrome asks for media with a Range header; a host then answers 206, which a cache cannot keep.
  const { deps, stores, fetched } = phone(async (request) =>
    request.headers.has('range')
      ? new Response('ID', { status: 206, headers: { 'content-type': 'audio/mpeg' } })
      : new Response('ID3', { status: 200, headers: { 'content-type': 'audio/mpeg' } }))
  const answer = await keepClip(new Request(clip, { headers: { range: 'bytes=0-' } }), 'pehra-clips-b1', deps)
  expect(answer.status).toBe(200)
  expect(fetched.every((request) => !request.headers.has('range'))).toBe(true)
  expect(stores.get('pehra-clips-b1')?.has(clip)).toBe(true)
  // The next time it plays, it comes from the phone.
  const again = await keepClip(new Request(clip, { headers: { range: 'bytes=0-' } }), 'pehra-clips-b1', deps)
  expect(await again.text()).toBe('ID3')
  expect(fetched.length).toBe(1)
})

test('a reply that is not audio is never kept as a clip', async () => {
  const { deps, stores } = phone(async () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }))
  await keepClip(new Request(clip), 'pehra-clips-b1', deps)
  expect(stores.get('pehra-clips-b1')?.size ?? 0).toBe(0)
})

test('on a stalled connection the kept page opens instead of waiting', async () => {
  const { deps, stores } = phone(() => new Promise<Response>(() => {}))
  stores.set('pehra-shell-b1', new Map([['./', new Response('kept page')]]))
  const answer = await openPage(new Request(`${site}/`), 'pehra-shell-b1', deps)
  expect(await answer.text()).toBe('kept page')
})

test('a new build clears the old build\'s page and clips', () => {
  expect(cachesToClear(['pehra-shell-a', 'pehra-shell-b', 'pehra-clips-a', 'pehra-clips-b', 'pehra-voices'], 'b'))
    .toEqual(['pehra-shell-a', 'pehra-clips-a'])
})
