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

test('each address shows its own page', async () => {
  render(<App />)
  expect(await screen.findByRole('link', { name: 'Watch a real night' })).toBeTruthy()
  go('#/proof')
  expect(await screen.findByRole('heading', { level: 1, name: 'The proof' })).toBeTruthy()
  go('#/night/fatehpur-2026-12-13')
  expect(await screen.findByRole('slider', { name: 'Time of night' })).toBeTruthy()
  go('#/nowhere')
  expect(await screen.findByText('This page is not part of the watch')).toBeTruthy()
})

test('a new page starts at its top, not where the last one was left', () => {
  render(<App />)
  scrollTo.mockClear()
  go('#/proof')
  expect(scrollTo).toHaveBeenCalledWith(0, 0)
})

test('a farmer’s page has no site menu, speaks Hindi first, and the register sits in the site', async () => {
  go('#/tonight/practice')
  render(<App />)
  expect(await screen.findByRole('button', { name: 'कर दिया' })).toBeTruthy()
  expect(screen.queryByRole('navigation')).toBeNull()
  go('#/register')
  expect(await screen.findByRole('heading', { level: 1, name: 'रात का रजिस्टर' })).toBeTruthy()
  expect(screen.getAllByRole('navigation').length).toBeGreaterThan(0)
})
