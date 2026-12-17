/* The service worker: with no network, the farmer's page still opens, from the copy the phone
   kept the last time (design 5.8). Built on its own as sw.js; the build writes in the list of
   files the farmer's page needs (vite.config.ts, keepFarmerPage). The verdict and its voice note
   are kept by the page itself (src/offline.ts). */

export type Route = 'network-first' | 'kept-first' | 'clip' | 'network'

/** How a request is answered. Only this site's own files are ever answered from the phone. */
export function routeFor(url: URL, mode: RequestMode, siteOrigin: string): Route {
  if (url.origin !== siteOrigin) return 'network'
  if (mode === 'navigate') return 'network-first'
  if (url.pathname.includes('/audio/labels/')) return 'clip'
  if (url.pathname.includes('/assets/')) return 'kept-first'
  return 'network'
}

/* ---------- the worker itself ---------- */

type WaitUntil = Event & { waitUntil(work: Promise<unknown>): void }
type Fetching = WaitUntil & { request: Request; respondWith(answer: Promise<Response>): void }
type Worker = {
  location: Location
  skipWaiting(): Promise<void>
  clients: { claim(): Promise<void> }
  addEventListener(type: 'install' | 'activate', listener: (event: WaitUntil) => void): void
  addEventListener(type: 'fetch', listener: (event: Fetching) => void): void
}

declare const __PEHRA_PRECACHE__: string[]
declare const __PEHRA_BUILD__: string

const worker = globalThis as unknown as Worker
const isWorker = typeof (globalThis as { WorkerGlobalScope?: unknown }).WorkerGlobalScope !== 'undefined'

if (isWorker) {
  const SHELL = `pehra-shell-${__PEHRA_BUILD__}`
  const CLIPS = 'pehra-clips'

  worker.addEventListener('install', (event) => {
    event.waitUntil(
      caches.open(SHELL).then((cache) => cache.addAll(['./', ...__PEHRA_PRECACHE__])).then(() => worker.skipWaiting()),
    )
  })

  worker.addEventListener('activate', (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((names) => Promise.all(
          names.filter((name) => name.startsWith('pehra-shell-') && name !== SHELL).map((name) => caches.delete(name)),
        ))
        .then(() => worker.clients.claim()),
    )
  })

  worker.addEventListener('fetch', (event) => {
    const { request } = event
    if (request.method !== 'GET') return
    const route = routeFor(new URL(request.url), request.mode, worker.location.origin)
    if (route === 'network') return
    if (route === 'network-first') event.respondWith(networkFirst(request, SHELL))
    else event.respondWith(keptFirst(request, route === 'clip' ? CLIPS : SHELL))
  })

  /** The page from the network when there is one, kept for next time; else the kept copy. */
  async function networkFirst(request: Request, store: string): Promise<Response> {
    try {
      const fresh = await fetch(request)
      if (fresh.ok) void caches.open(store).then((cache) => cache.put('./', fresh.clone()))
      return fresh
    } catch {
      // Every page of the site is the same index.html; the route is in the hash.
      return (await caches.match('./')) ?? Response.error()
    }
  }

  /** A built file or a clip: the kept copy if there is one, else the network, then kept. */
  async function keptFirst(request: Request, store: string): Promise<Response> {
    // ignoreVary: a module script is asked for with an Origin header, the kept copy was not, and
    // the server's 'Vary: Origin' would then refuse a file whose name already fixes its content.
    const kept = await caches.match(request, { ignoreSearch: true, ignoreVary: true })
    if (kept) return kept
    const fresh = await fetch(request)
    if (fresh.ok && fresh.status === 200) void caches.open(store).then((cache) => cache.put(request, fresh.clone()))
    return fresh
  }
}
