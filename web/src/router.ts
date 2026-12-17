import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'landing' }
  | { name: 'night'; id: string | null }
  | { name: 'proof' }
  | { name: 'missing' }

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  if (parts.length === 0) return { name: 'landing' }
  if (parts[0] === 'night' && parts.length <= 2) return { name: 'night', id: parts[1] ?? null }
  if (parts[0] === 'proof' && parts.length === 1) return { name: 'proof' }
  return { name: 'missing' }
}

export const href = {
  landing: '#/',
  night: (id?: string) => (id ? `#/night/${id}` : '#/night'),
  proof: '#/proof',
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '')
  return parseRoute(hash)
}
