/* Pictures drawn the way mandana is drawn: white chalk line on an ochre wall, by hand.
   Each shows a real thing a farmer handles. They are never the only carrier of meaning:
   a word and a spoken clip go with every one. */

import type { ReactNode } from 'react'
import './mandana.css'

export type PictureName =
  | 'water' | 'cover' | 'hoe' | 'speaker' | 'thermometer' | 'moon' | 'tally' | 'neighbour' | 'sky'

const DRAWINGS: Record<PictureName, ReactNode> = {
  // A young plant with water running down the furrow beside it.
  water: (
    <>
      <path d="M32 34V17" />
      <path d="M32 24c-7-1-10-5-10-10 6 0 10 4 10 10zM32 21c7-1 10-5 10-10-6 0-10 4-10 10z" />
      <path d="M6 40c5-5 9 5 14 0s9 5 14 0 9 5 14 0 7 3 10 1" />
      <path d="M6 49c5-5 9 5 14 0s9 5 14 0 9 5 14 0 7 3 10 1" />
      <path d="M50 20c-2 3-3 5-3 7a3 3 0 006 0c0-2-1-4-3-7zM14 22c-1.500 2.300-2.300 3.800-2.300 5.300a2.300 2.300 0 004.600 0c0-1.500-.800-3-2.300-5.300z" />
    </>
  ),
  // A nursery bed under a low arch of sacking, pegged at both ends.
  cover: (
    <>
      <path d="M5 46h54" />
      <path d="M9 46C9 22 55 22 55 46" />
      <path d="M17 34l4-6M27 29l3-6M37 29l-3-6M47 34l-4-6" />
      <path d="M22 46v-6M32 46v-9M42 46v-6" />
      <path d="M22 41c-3 0-4-2-4-4M32 38c3 0 4-2 4-4M42 41c3 0 4-2 4-4" />
      <path d="M6 41l3 5M58 41l-3 5" />
    </>
  ),
  // A hoe, set aside and struck through.
  hoe: (
    <>
      <path d="M18 52L42 18" />
      <path d="M42 18l11 3-5 9-9-6z" />
      <path d="M12 16l40 36" className="mandana__strike" />
      <path d="M8 56h48" strokeDasharray="0.1 7" />
    </>
  ),
  // The loudspeaker on the village pole.
  speaker: (
    <>
      <path d="M20 26l20-13v38L20 38z" />
      <path d="M11 26h9v12h-9z" />
      <path d="M15 38v17" />
      <path d="M46 23c5 5 5 13 0 18M51 17c9 9 9 21 0 30" />
    </>
  ),
  thermometer: (
    <>
      <path d="M27 12a5 5 0 0110 0v25a10 10 0 11-10 0z" />
      <path d="M32 45V24" />
      <circle cx="32" cy="45.500" r="4" className="mandana__fill" />
      <path d="M41 16h5M41 23h5M41 30h5" />
    </>
  ),
  moon: (
    <>
      <path d="M40 10a22 22 0 100 44 17 17 0 010-44z" />
      <path d="M14 14v.100M22 30v.100M10 40v.100M50 26v.100M54 44v.100" className="mandana__dot" />
    </>
  ),
  // Chalk tallies on the wall: the nights Pehra has counted.
  tally: (
    <>
      <path d="M10 14v20M17 14v20M24 14v20M31 14v20M6 30l29-12" />
      <path d="M42 14v20M49 14v20M56 14v20" />
      <path d="M10 42v12M17 42v12M24 42v12" />
      <path d="M36 50h22" strokeDasharray="0.1 6" />
    </>
  ),
  // Two neighbours, one calling across to the other.
  neighbour: (
    <>
      <circle cx="19" cy="20" r="6" />
      <path d="M12 15c3-6 11-6 14 0" />
      <path d="M8 50c0-12 4-18 11-18s11 6 11 18" />
      <path d="M27 36l8-8" />
      <circle cx="46" cy="24" r="5.500" />
      <path d="M40 19c3-5 9-5 12 0" />
      <path d="M36 52c0-11 4-16 10-16s10 5 10 16" />
    </>
  ),
  // Evening sky: sun going down behind the field, a cloud, the first star.
  sky: (
    <>
      <path d="M6 46h52" />
      <path d="M20 46a12 12 0 0124 0" />
      <path d="M32 26v-5M18 32l-4-3M46 32l4-3" />
      <path d="M40 18c0-4 6-5 7-1 4-1 6 4 2 6H41c-4 0-4-5-1-5z" />
      <path d="M12 14v.100" className="mandana__dot" />
      <path d="M10 54c4-3 8 3 12 0s8 3 12 0 8 3 12 0 6 2 8 1" />
    </>
  ),
}

type Props = { name: PictureName; size?: number; framed?: boolean; className?: string }

export function Picture({ name, size = 56, framed = false, className }: Props) {
  return (
    <svg
      className={['mandana', framed ? 'mandana--framed' : '', className].filter(Boolean).join(' ')}
      width={size}
      height={size}
      viewBox={framed ? '-10 -10 84 84' : '0 0 64 64'}
      aria-hidden="true"
      focusable="false"
    >
      {framed && (
        <>
          <rect x="-7" y="-7" width="78" height="78" rx="3" className="mandana__frame" />
          <rect x="-2" y="-2" width="68" height="68" className="mandana__beads" />
        </>
      )}
      {DRAWINGS[name]}
    </svg>
  )
}
