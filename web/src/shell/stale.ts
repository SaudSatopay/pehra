/* After a new copy of the site goes up, a browser that kept the old page asks for pieces (chunks)
   that no longer exist. The page then opens itself fresh, once: a note in sessionStorage says it
   just did, so a piece that is truly missing shows the "did not open" screen instead of a loop. */

const NOTE = 'pehra.fresh-at'
const QUIET_MS = 30_000

const GONE =
  /dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload|ChunkLoadError|Loading chunk/i

export function isStalePiece(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return error.name === 'ChunkLoadError' || GONE.test(error.message)
}

function lastFresh(): number {
  try {
    return Number(sessionStorage.getItem(NOTE)) || 0
  } catch {
    return Date.now() // no storage: never reload on our own
  }
}

/** True if the page has not just opened itself fresh, so it may. Reads only. */
export function mayOpenFresh(): boolean {
  return Date.now() - lastFresh() > QUIET_MS
}

/** Opens the page fresh unless it just did; says whether it did. */
export function openFreshOnce(): boolean {
  if (!mayOpenFresh()) return false
  try {
    sessionStorage.setItem(NOTE, String(Date.now()))
  } catch {
    return false
  }
  window.location.reload()
  return true
}

/** Vite fires vite:preloadError when a piece fails to load; answer it once. */
export function watchStaleBuild(): () => void {
  const onError = (event: Event) => {
    if (openFreshOnce()) event.preventDefault()
  }
  window.addEventListener('vite:preloadError', onError)
  return () => window.removeEventListener('vite:preloadError', onError)
}
