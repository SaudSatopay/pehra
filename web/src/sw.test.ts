import { expect, test } from 'vitest'
import { routeFor } from './sw'

const site = 'https://main.example.amplifyapp.com'

test('opening any page of the site tries the network, then the copy kept on the phone', () => {
  expect(routeFor(new URL(`${site}/`), 'navigate', site)).toBe('network-first')
  expect(routeFor(new URL(`${site}/index.html`), 'navigate', site)).toBe('network-first')
})

test('the built code and fonts come from the phone once kept', () => {
  expect(routeFor(new URL(`${site}/assets/Tonight-DG-lJS4E.js`), 'cors', site)).toBe('kept-first')
  expect(routeFor(new URL(`${site}/assets/anek-devanagari.woff2`), 'cors', site)).toBe('kept-first')
})

test('a spoken label is kept the first time it plays', () => {
  expect(routeFor(new URL(`${site}/audio/labels/farmer.stamp.done.mp3`), 'no-cors', site)).toBe('clip')
})

test('the API and the voice notes are never answered from a stale copy', () => {
  expect(routeFor(new URL('https://abc.execute-api.ap-south-1.amazonaws.com/tonight/tok'), 'cors', site)).toBe('network')
  expect(routeFor(new URL('https://bucket.s3.amazonaws.com/voice/x.mp3?X-Amz-Signature=1'), 'no-cors', site)).toBe('network')
})
