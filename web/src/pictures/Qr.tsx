/* A QR code drawn as plain SVG squares: dark ink on white, so any phone camera reads it. */

import { useMemo } from 'react'
import { encode } from 'uqr'

export function Qr({ text, label, size = 168 }: { text: string; label: string; size?: number }) {
  const { runs, modules } = useMemo(() => {
    const code = encode(text, { ecc: 'M', border: 2 })
    // One rectangle per run of dark modules in a row keeps the drawing small.
    const found: [number, number, number][] = []
    code.data.forEach((row, y) => {
      let start = -1
      row.forEach((dark, x) => {
        if (dark && start < 0) start = x
        if ((!dark || x === row.length - 1) && start >= 0) {
          found.push([start, y, (dark ? x + 1 : x) - start])
          start = -1
        }
      })
    })
    return { runs: found, modules: code.size }
  }, [text])

  return (
    <svg
      className="qr"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${modules} ${modules}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
    >
      <rect width={modules} height={modules} fill="#ffffff" />
      {runs.map(([x, y, width]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={width} height={1} fill="#0a0e24" />
      ))}
    </svg>
  )
}
