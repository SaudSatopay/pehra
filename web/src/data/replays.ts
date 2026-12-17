import proofJson from './proof.json'
import indexJson from './replay/index.json'
import type { Proof, Replay, ReplayIndexEntry } from './types'

const files = import.meta.glob<Replay>('./replay/*-*.json', { eager: true, import: 'default' })

export const NIGHTS = indexJson as ReplayIndexEntry[]
export const PROOF = proofJson as unknown as Proof

const byId = new Map<string, Replay>(Object.values(files).map((replay) => [replay.id, replay]))

export function loadReplay(id: string | null): Replay | null {
  return (id && byId.get(id)) || null
}

/** The night a visitor sees first: this week's frost at Fatehpur. */
export const FIRST_NIGHT = NIGHTS[0].id
