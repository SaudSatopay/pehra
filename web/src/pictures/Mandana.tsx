/* Pictures drawn the way mandana is drawn: white chalk line on an ochre wall, by hand.
   Each shows a real thing a farmer handles. They are never the only carrier of meaning:
   a word and a spoken clip go with every one. */

import type { ReactNode } from 'react'
import './mandana.css'

export type PictureName =
  | 'water' | 'cover' | 'hoe' | 'speaker' | 'thermometer' | 'moon' | 'tally' | 'neighbour' | 'sky'
  | 'done' | 'here' | 'vegetable' | 'mustard' | 'potato' | 'nursery' | 'ravana' | 'diya'
  | 'frost_leaf' | 'green_leaf'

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
  // A hand closing round the handle of a water tap; water falls from the spout.
  done: (
    <>
      <path d="M6 20v18" />
      <path d="M6 24h28c6 0 10 4 10 10v8M6 32h26c2.500 0 4 1.500 4 4v6M36 42h8" />
      <path d="M24 24v-7M17 17h14" />
      <path d="M14 18c0-6 4-10 10-10s10 4 10 10" />
      <path d="M19 9.500v6M24 8v7M29 9.500v6" />
      <path d="M40 48c-2 3-3 5-3 7a3 3 0 006 0c0-2-1-4-3-7z" />
    </>
  ),
  // A marker standing in a ploughed field.
  here: (
    <>
      <path d="M32 6a10 10 0 0110 10c0 8-10 18-10 18S22 24 22 16A10 10 0 0132 6z" />
      <circle cx="32" cy="16" r="3.500" />
      <path d="M8 40c8-4 40-4 48 0M4 48c10-5 46-5 56 0M2 57c12-6 48-6 60 0" />
    </>
  ),
  // A cauliflower: the white curd sitting in its leaves.
  vegetable: (
    <>
      <path d="M17 32c0-9 7-14 15-14s15 5 15 14" />
      <path d="M21 27a4 4 0 017-2 4 4 0 017 0 4 4 0 017 2" />
      <path d="M25 22a4 4 0 017 0 4 4 0 017 0" />
      <path d="M9 30c3 12 12 18 23 18s20-6 23-18c-6 2-11 6-14 12-2-3-5-5-9-5s-7 2-9 5c-3-6-8-10-14-12z" />
      <path d="M32 48v10M26 58h12" />
    </>
  ),
  // A mustard stalk in flower, with pods along it.
  mustard: (
    <>
      <path d="M32 60V12" />
      <path d="M32 40L21 28M32 30l11-11M32 50l10-9" />
      <path d="M32 10v.100M29 12v.100M35 12v.100M32 14v.100" className="mandana__dot" />
      <path d="M21 26v.100M18 28v.100M24 28v.100M21 30v.100" className="mandana__dot" />
      <path d="M43 17v.100M40 19v.100M46 19v.100M43 21v.100" className="mandana__dot" />
      <path d="M32 46l-7-3M32 36l-6-4M42 41l4 3" />
      <path d="M32 60c-9-1-13-6-13-12 6 1 11 5 13 12z" />
    </>
  ),
  // A potato plant above the ground and its tubers below.
  potato: (
    <>
      <path d="M4 30h56" />
      <path d="M32 30V14" />
      <path d="M32 22c-7 0-11-4-11-9 7 0 11 4 11 9zM32 18c7 0 11-4 11-9-7 0-11 4-11 9z" />
      <path d="M32 30v5M32 34l-10 6M32 34l10 6" />
      <ellipse cx="18" cy="46" rx="9" ry="6" />
      <ellipse cx="46" cy="46" rx="9" ry="6" />
      <ellipse cx="32" cy="55" rx="8" ry="5" />
      <path d="M15 45v.100M21 47v.100M43 45v.100M49 47v.100M30 54v.100" className="mandana__dot" />
    </>
  ),
  // A raised nursery bed with a row of seedlings.
  nursery: (
    <>
      <path d="M4 42h56M8 42v10h48V42" />
      <path d="M14 52v.100M26 52v.100M38 52v.100M50 52v.100" className="mandana__dot" />
      <path d="M14 42v-9M26 42v-11M38 42v-11M50 42v-9" />
      <path d="M14 36c-3 0-5-2-5-5 3 0 5 2 5 5zM14 35c3 0 5-2 5-5-3 0-5 2-5 5z" />
      <path d="M26 34c-3 0-5-2-5-5 3 0 5 2 5 5zM26 33c3 0 5-2 5-5-3 0-5 2-5 5z" />
      <path d="M38 34c-3 0-5-2-5-5 3 0 5 2 5 5zM38 33c3 0 5-2 5-5-3 0-5 2-5 5z" />
      <path d="M50 36c-3 0-5-2-5-5 3 0 5 2 5 5zM50 35c3 0 5-2 5-5-3 0-5 2-5 5z" />
    </>
  ),
  // The Ravana effigy of Dussehra: many heads, a crown, arms out, flames at its feet.
  ravana: (
    <>
      <path d="M26 54l3-24h6l3 24z" />
      <path d="M29 34l-11 9M35 34l11 9" />
      <circle cx="20" cy="23" r="3.500" />
      <circle cx="26" cy="23" r="3.500" />
      <circle cx="32" cy="23" r="3.500" />
      <circle cx="38" cy="23" r="3.500" />
      <circle cx="44" cy="23" r="3.500" />
      <path d="M26 16l2-5 4 4 4-4 2 5" />
      <path d="M22 60c-3-3 0-6-1-9 4 2 5 6 1 9zM42 60c3-3 0-6 1-9-4 2-5 6-1 9z" />
      <path d="M12 60h40" />
    </>
  ),
  // A row of clay lamps for Diwali.
  diya: (
    <>
      <path d="M4 40h16c0 6-3 9-8 9s-8-3-8-9zM24 40h16c0 6-3 9-8 9s-8-3-8-9zM44 40h16c0 6-3 9-8 9s-8-3-8-9z" />
      <path d="M12 37c-3-3-2-8 0-12 2 4 3 9 0 12zM32 37c-3-3-2-8 0-12 2 4 3 9 0 12zM52 37c-3-3-2-8 0-12 2 4 3 9 0 12z" />
      <path d="M4 56h56" strokeDasharray="0.1 6" />
    </>
  ),
  // A leaf rimed with frost.
  frost_leaf: (
    <>
      <path d="M10 54C10 28 28 10 54 10c0 26-18 44-44 44z" />
      <path d="M10 54L46 18" />
      <path d="M30 24v8M26.500 26l7 4M26.500 30l7-4" />
      <path d="M42 30v8M38.500 32l7 4M38.500 36l7-4" />
      <path d="M24 38v8M20.500 40l7 4M20.500 44l7-4" />
    </>
  ),
  // A green leaf, its veins open, a drop of dew on it.
  green_leaf: (
    <>
      <path d="M10 54C10 28 28 10 54 10c0 26-18 44-44 44z" />
      <path d="M10 54L46 18" />
      <path d="M20 44l-1-9M28 36l-1-10M36 28l-1-8M20 44l9 1M28 36l10 1M36 28l9 1" />
      <path d="M44 38c-1.500 2-2.300 3.500-2.300 5a2.300 2.300 0 004.600 0c0-1.500-.800-3-2.300-5z" />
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
      data-picture={name}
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
