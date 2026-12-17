import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// The build-budget test runs in plain Node, with no page.
const inPage = typeof window !== 'undefined'

afterEach(() => {
  if (!inPage) return
  cleanup()
  localStorage.clear()
})

/* jsdom has no canvas. The cloth treats a missing context as "nothing to paint". */
if (inPage) {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
}
