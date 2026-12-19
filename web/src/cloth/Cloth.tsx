import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { dotLattice } from './lattice'
import { growField } from '../film/field'
import { growFrost } from '../film/frost'
import { makeGrain, paintCloth } from './paint'
import { clockHour, NIGHT_START, nightHour } from './sky'
import './cloth.css'

export type ClothSize = { width: number; height: number }
export type ClothShown = ClothSize & { hour: number; skyTop: number; fieldTop: number }

type Props = {
  hour: number // clock hour, e.g. 17.5
  frost: number // 0 at the top of the sky, 1 at the field's edge
  fieldFrost?: number // 0 to 1: how much of the field has turned white
  lit?: boolean
  label: string
  intro?: boolean // let the night fall once when the cloth first appears
  skyTop?: number
  fieldTop?: number
  lanternX?: number
  seed?: number
  className?: string
  children?: (shown: ClothShown) => ReactNode
}

const INTRO_MS = 3200

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

function ease(progress: number): number {
  return progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2
}

export function Cloth({
  hour, frost, fieldFrost = 0, lit = false, label, intro = false,
  skyTop = 0.12, fieldTop = 0.78, lanternX = 0.14, seed = 1913, className, children,
}: Props) {
  const frameRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState<ClothSize>({ width: 360, height: 440 })
  const [progress, setProgress] = useState(() => (intro && !prefersReducedMotion() ? 0 : 1))

  useEffect(() => {
    const frame = frameRef.current
    if (!frame || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setSize({ width: Math.round(width), height: Math.round(height) })
    })
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (progress >= 1) return
    let handle = 0
    let began = 0
    const step = (now: number) => {
      began ||= now
      const next = Math.min(1, (now - began) / INTRO_MS)
      setProgress(next)
      if (next < 1) handle = requestAnimationFrame(step)
    }
    handle = requestAnimationFrame(step)
    return () => cancelAnimationFrame(handle)
    // Runs once: the intro plays from mount and never restarts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const eased = ease(progress)
  const shownHour = NIGHT_START + (nightHour(hour) - NIGHT_START) * eased
  const shownFrost = frost * eased
  const shownField = fieldFrost * Math.max(0, (eased - 0.6) / 0.4)

  const assets = useMemo(() => {
    // One block's repeat for a phone, a little wider on a big screen; rows at half that, so the
    // trellis makes square diamonds.
    const unit = Math.min(34, Math.max(24, size.width / 24))
    const cols = Math.max(12, Math.round(size.width / unit))
    const rows = Math.max(16, Math.round(size.height / (unit / 2)))
    // The crop stands in the band below the field's edge, on a thin line of soil.
    const soil = size.height - Math.max(5, size.height * 0.018)
    const field = growField(
      { width: size.width, height: size.height, left: 0, right: size.width, top: 0, danger: fieldTop * size.height, soil },
      seed,
      size.width >= 700,
    )
    return { dots: dotLattice(seed, rows, cols), rows, cols, field, ice: growFrost(field.seeds, seed + 7) }
  }, [size.width, size.height, seed, fieldTop])

  const grain = useMemo(() => makeGrain(size.width, size.height, seed), [size.width, size.height, seed])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    if (canvas.width !== size.width * ratio || canvas.height !== size.height * ratio) {
      canvas.width = size.width * ratio
      canvas.height = size.height * ratio
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    paintCloth(ctx, size.width, size.height, {
      hour: clockHour(shownHour), frost: shownFrost, fieldFrost: shownField,
      lit: lit && eased > 0.2, skyTop, fieldTop, lanternX,
    }, { ...assets, grain })
  }, [size, assets, grain, shownHour, shownFrost, shownField, lit, eased, skyTop, fieldTop, lanternX])

  return (
    <div ref={frameRef} className={['cloth', className].filter(Boolean).join(' ')}>
      <canvas
        ref={canvasRef}
        className="cloth__dye"
        role="img"
        aria-label={label}
        data-hour={clockHour(shownHour).toFixed(2)}
        data-frost={shownFrost.toFixed(2)}
      />
      {children?.({ ...size, hour: shownHour, skyTop, fieldTop })}
    </div>
  )
}
