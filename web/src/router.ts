import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'landing' }
  | { name: 'night'; id: string | null }
  | { name: 'proof' }
  | { name: 'tonight'; token: string }
  | { name: 'enrol'; key: string | null }
  | { name: 'register'; key: string | null }
  | { name: 'missing' }

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  const [page, value, ...rest] = parts
  if (!page) return { name: 'landing' }
  if (rest.length) return { name: 'missing' }
  if (page === 'night') return { name: 'night', id: value ?? null }
  if (page === 'proof' && !value) return { name: 'proof' }
  if (page === 'tonight' && value) return { name: 'tonight', token: value }
  if (page === 'enrol') return { name: 'enrol', key: value ?? null }
  if (page === 'register') return { name: 'register', key: value ?? null }
  return { name: 'missing' }
}

const part = encodeURIComponent

export const href = {
  landing: '#/',
  night: (id?: string) => (id ? `#/night/${part(id)}` : '#/night'),
  proof: '#/proof',
  tonight: (token: string) => `#/tonight/${part(token)}`,
  enrol: (key: string) => `#/enrol/${part(key)}`,
  register: (key?: string) => (key ? `#/register/${part(key)}` : '#/register'),
}

/** The pages a farmer uses: Hindi first, no site menu, nothing that needs reading to get around. */
export function farmerPage(route: Route): boolean {
  return route.name === 'tonight' || route.name === 'enrol'
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '')
  return parseRoute(hash)
}
