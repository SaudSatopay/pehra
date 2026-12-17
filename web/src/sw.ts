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

/* ---------- what the worker does, given the phone's caches and network ---------- */

type Store = {
  put(key: RequestInfo, response: Response): Promise<void>
  match(key: RequestInfo): Promise<Response | undefined>
}

export type WorkerDeps = {
  open(name: string): Promise<Store>
  match(key: RequestInfo): Promise<Response | undefined>
  fetch(request: Request): Promise<Response>
  wait(ms: number): Promise<void>
}

/** How long a page open waits for the network before the kept copy is shown instead. */
const PAGE_WAIT_MS = 4000

/** The caches a new build no longer needs: an older build's page, and its spoken clips (which
    may have been recorded again since). The kept voice notes are the page's own business. */
export function cachesToClear(names: string[], build: string): string[] {
  return names.filter((name) =>
    (name.startsWith('pehra-shell-') && name !== `pehra-shell-${build}`)
    || (name.startsWith('pehra-clips') && name !== `pehra-clips-${build}`))
}

/** The page from the network, kept for next time. On a stalled connection the kept copy is
    shown after a few seconds instead; with no network at all, at once. */
export async function openPage(request: Request, shell: string, deps: WorkerDeps): Promise<Response> {
  const network = deps.fetch(request).then((fresh) => {
    if (fresh.ok) {
      const copy = fresh.clone() // before the page starts reading the body
      void deps.open(shell).then((cache) => cache.put('./', copy))
    }
    return fresh
  })
  // Every page of the site is the same index.html; the route is in the hash.
  const kept = await deps.match('./')
  if (!kept) return network.catch(() => Response.error())
  return Promise.race([network.catch(() => kept), deps.wait(PAGE_WAIT_MS).then(() => kept)])
}

/** A spoken label: the kept copy, else the whole file from the network, kept if it is audio.
    The phone asks for media in pieces (a Range header), and a piece cannot be kept. */
export async function keepClip(request: Request, store: string, deps: WorkerDeps): Promise<Response> {
  const cache = await deps.open(store)
  const kept = await cache.match(request.url)
  if (kept) return kept
  const fresh = await deps.fetch(new Request(request.url))
  if (fresh.status === 200 && (fresh.headers.get('content-type') ?? '').startsWith('audio/')) {
    await cache.put(request.url, fresh.clone())
  }
  return fresh
}

/** A built file: the kept copy if there is one, else the network, then kept. */
async function keptFirst(request: Request, store: string, deps: WorkerDeps): Promise<Response> {
  const kept = await deps.match(request)
  if (kept) return kept
  const fresh = await deps.fetch(request)
  if (fresh.status === 200) {
    const copy = fresh.clone()
    void deps.open(store).then((cache) => cache.put(request, copy))
  }
  return fresh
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
  const CLIPS = `pehra-clips-${__PEHRA_BUILD__}`
  const deps: WorkerDeps = {
    open: (name) => caches.open(name),
    // ignoreVary: a module script is asked for with an Origin header, the kept copy was not, and
    // the server's 'Vary: Origin' would then refuse a file whose name already fixes its content.
    match: (key) => caches.match(key, { ignoreSearch: true, ignoreVary: true }),
    fetch: (request) => fetch(request),
    wait: (ms) => new Promise((done) => setTimeout(done, ms)),
  }

  worker.addEventListener('install', (event) => {
    event.waitUntil(
      caches.open(SHELL).then((cache) => cache.addAll(['./', ...__PEHRA_PRECACHE__])).then(() => worker.skipWaiting()),
    )
  })

  worker.addEventListener('activate', (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((names) => Promise.all(cachesToClear(names, __PEHRA_BUILD__).map((name) => caches.delete(name))))
        .then(() => worker.clients.claim()),
    )
  })

  worker.addEventListener('fetch', (event) => {
    const { request } = event
    if (request.method !== 'GET') return
    const route = routeFor(new URL(request.url), request.mode, worker.location.origin)
    if (route === 'network') return
    if (route === 'network-first') event.respondWith(openPage(request, SHELL, deps))
    else if (route === 'clip') event.respondWith(keepClip(request, CLIPS, deps))
    else event.respondWith(keptFirst(request, SHELL, deps))
  })
}
