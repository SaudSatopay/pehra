import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from '../api'
import { player } from '../audio/player'
import { fakeApi, renderWith } from '../test/fakeApi'
import { Enrol } from './Enrol'

type Position = { coords: { latitude: number; longitude: number } }
let locate: (ok: (p: Position) => void, fail: (e: { code: number }) => void) => void

beforeEach(() => {
  vi.spyOn(player, 'play').mockResolvedValue(true)
  locate = (ok) => ok({ coords: { latitude: 27.99412, longitude: 74.95631 } })
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition: (ok: never, fail: never) => locate(ok, fail) } })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const typed = () => document.querySelectorAll('input[type="text"], input:not([type]), textarea')

async function throughFarmerSteps() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'खेत यहीं है' }))
  })
  fireEvent.click(screen.getByRole('button', { name: 'सब्ज़ी' }))
  fireEvent.click(screen.getByRole('button', { name: 'दिवाली के बाद' }))
}

test('enrol has no text input for the farmer steps', async () => {
  renderWith(<Enrol helperKey="key-1" />)
  expect(screen.getByText('खेत कहाँ है?')).toBeTruthy()
  expect(typed().length).toBe(0)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'खेत यहीं है' }))
  })
  expect(screen.getByText('खेत में क्या है?')).toBeTruthy()
  expect(typed().length).toBe(0)
  for (const crop of ['सब्ज़ी', 'सरसों', 'आलू', 'नर्सरी']) {
    expect(screen.getByRole('button', { name: crop }).querySelector('svg.mandana')).toBeTruthy()
  }
  fireEvent.click(screen.getByRole('button', { name: 'सब्ज़ी' }))
  expect(screen.getByText('बुवाई कब हुई?')).toBeTruthy()
  expect(typed().length).toBe(0)
  fireEvent.click(screen.getByRole('button', { name: 'दिवाली के बाद' }))
  expect(screen.getByText('यह हिस्सा सहायक भरें।')).toBeTruthy()
  expect(typed().length).toBeGreaterThan(0)
})

test('sown choices are festival anchors, each with its picture', async () => {
  renderWith(<Enrol helperKey="key-1" />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'खेत यहीं है' }))
  })
  fireEvent.click(screen.getByRole('button', { name: 'सरसों' }))
  const pictures = (name: string) =>
    [...screen.getByRole('button', { name }).querySelectorAll('svg[data-picture]')].map((svg) => svg.getAttribute('data-picture'))
  expect(pictures('दशहरे से पहले')).toEqual(['ravana'])
  expect(pictures('दशहरे और दिवाली के बीच')).toEqual(['ravana', 'diya'])
  expect(pictures('दिवाली के बाद')).toEqual(['diya'])
  expect(screen.getByRole('button', { name: 'पता नहीं' })).toBeTruthy()
})

test('every choice says itself aloud when tapped', async () => {
  renderWith(<Enrol helperKey="key-1" />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'खेत यहीं है' }))
  })
  fireEvent.click(screen.getByRole('button', { name: 'आलू' }))
  expect(vi.mocked(player.play).mock.calls.at(-1)![0]).toMatchObject({ text: 'आलू', lang: 'hi' })
})

test('the helper adds the field and gets a card with two codes to scan', async () => {
  const api = fakeApi()
  renderWith(<Enrol helperKey="key-1" />, { api })
  await throughFarmerSteps()
  fireEvent.change(screen.getByLabelText('किसान का नाम'), { target: { value: 'सीता देवी' } })
  fireEvent.change(screen.getByLabelText('जवाब न आए तो किस पड़ोसी को बताएँ'), { target: { value: 'मोहन' } })
  fireEvent.click(screen.getByLabelText('खेत नीची जगह है, जहाँ ठंडी हवा रुकती है'))
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'खेत जोड़िए' }))
  })
  expect(api.enrol).toHaveBeenCalledWith('key-1', {
    name: 'सीता देवी', name_en: '', neighbour_name: 'मोहन', lat: 27.994, lon: 74.956,
    crop: 'vegetable', sown: 'after_diwali', low_lying: true,
  })
  expect(screen.getByText('खेत जुड़ गया')).toBeTruthy()
  const codes = screen.getAllByRole('img', { name: /स्कैन/ })
  expect(codes.length).toBe(2)
  expect(codes[0].querySelectorAll('rect').length).toBeGreaterThan(50)
  expect(screen.getByRole('link', { name: 'https://pehra.example/#/tonight/abc' })).toBeTruthy()
})

test('a name is needed before the field can be added', async () => {
  const api = fakeApi()
  renderWith(<Enrol helperKey="key-1" />, { api })
  await throughFarmerSteps()
  expect((screen.getByRole('button', { name: 'खेत जोड़िए' }) as HTMLButtonElement).disabled).toBe(true)
})

test('if the phone will not give its place, the page says what to do and offers villages', async () => {
  locate = (_ok, fail) => fail({ code: 1 })
  renderWith(<Enrol helperKey="key-1" />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'खेत यहीं है' }))
  })
  expect(screen.getByRole('alert').textContent).toContain('नीचे से गाँव चुनिए')
  const villages = screen.getByRole('group', { name: 'या गाँव चुनिए' })
  fireEvent.click(within(villages).getByRole('button', { name: 'फतेहपुर, सीकर' }))
  expect(screen.getByText('खेत में क्या है?')).toBeTruthy()
})

test('a wrong helper link is told so when the field is sent', async () => {
  const api = fakeApi({ enrol: vi.fn(async () => { throw new ApiError('no_key') }) })
  renderWith(<Enrol helperKey="wrong" />, { api })
  await throughFarmerSteps()
  fireEvent.change(screen.getByLabelText('किसान का नाम'), { target: { value: 'सीता' } })
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'खेत जोड़िए' }))
  })
  expect(screen.getByRole('alert').textContent).toContain('सहायक लिंक सही नहीं है')
})

test('with no helper key there is nothing to fill in', () => {
  renderWith(<Enrol helperKey={null} />)
  expect(screen.queryByRole('button', { name: 'खेत यहीं है' })).toBeNull()
  expect(screen.getByText(/सहायक लिंक/)).toBeTruthy()
})
