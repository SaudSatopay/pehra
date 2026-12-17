/* The watchman's hurricane lantern: Pehra's mark. Chalk line when dark, saffron when a call is out. */

type Props = { lit?: boolean; size?: number; title?: string; className?: string }

export function Lantern({ lit = false, size = 48, title, className }: Props) {
  return (
    <svg
      className={['lantern', lit ? 'lantern--lit' : '', className].filter(Boolean).join(' ')}
      width={size * 0.75}
      height={size}
      viewBox="0 0 48 64"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      data-lit={lit ? 'true' : 'false'}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {lit && <circle className="lantern__glow" cx="24" cy="34" r="22" stroke="none" />}
      <path d="M10 23C10 3 38 3 38 23" />
      <circle cx="24" cy="8.5" r="2.6" />
      <path d="M19 12.5h10l2.5 6h-15z" />
      <path d="M13 21v25M35 21v25" />
      <path
        className="lantern__glass"
        d="M17 22.5c-5.5 7-5.5 15.500 0 22h14c5.500-6.500 5.500-15 0-22z"
      />
      <path className="lantern__flame" d="M24 41c-4.200-3.600-1.400-7.800 0-12.500 1.400 4.700 4.200 8.900 0 12.500z" />
      <path d="M11.500 46.500h25l-2.300 10.500h-20.400z" />
      <path d="M10 60h28" />
    </svg>
  )
}
