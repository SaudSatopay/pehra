import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'

const scrollTo = vi.fn()

beforeEach(() => {
  vi.stubGlobal('scrollTo', scrollTo)
  scrollTo.mockClear()
  window.location.hash = ''
})

afterEach(() => vi.unstubAllGlobals())

function go(hash: string) {
  act(() => {
    window.location.hash = hash
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

test('each address shows its own page', () => {
  render(<App />)
  expect(screen.getByRole('link', { name: 'Watch a real night' })).toBeTruthy()
  go('#/proof')
  expect(screen.getByRole('heading', { level: 1, name: 'The proof' })).toBeTruthy()
  go('#/night/fatehpur-2026-12-13')
  expect(screen.getByRole('slider', { name: 'Time of night' })).toBeTruthy()
  go('#/nowhere')
  expect(screen.getByText('This page is not part of the watch')).toBeTruthy()
})

test('a new page starts at its top, not where the last one was left', () => {
  render(<App />)
  scrollTo.mockClear()
  go('#/proof')
  expect(scrollTo).toHaveBeenCalledWith(0, 0)
})
