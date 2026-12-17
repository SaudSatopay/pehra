/* A stand-in for the deployed API, for looking at every state of the farmer's page and the
   register on this computer. Every answer here is a fixed sample, not the watch.
   Run: node scripts/fixture-api.mjs   then start Vite with VITE_PEHRA_API=http://localhost:8787 */

import { createServer } from 'node:http'

const field = { name: 'रामलाल', name_en: 'Ramlal', crop: 'vegetable', label: 'SIMULATED' }
const why = [
  { rule: 'forecast', en: 'Lowest forecast temperature tonight: 7.9°C at 6 AM.', hi: 'आज रात अनुमान का सबसे कम पारा: सुबह 6 बजे 7.9°C।' },
  { rule: 'gap', en: 'Clear, still and dry: the field runs 6.4°C below the forecast here.', hi: 'साफ़, शांत और सूखी रात: यहाँ खेत अनुमान से 6.4°C नीचे जाता है।' },
  { rule: 'band', en: 'Chance of 2°C or lower on the field: 0.62. At 0.50 or more, Pehra calls.', hi: 'खेत पर 2°C या कम का डर: 0.62। 0.50 या ज़्यादा पर पहरा ख़बर देता है।' },
]
const night = (state, more = {}) => ({
  evening: '2026-12-13', state, label: 'SIMULATED', learning: false, low: 1, threshold: 2,
  advice: ['water_evening', 'cover_nursery'], audio: null, answer: null, outcome: null, why,
  message: { kind: 'call', hi: 'नमस्कार रामलाल जी। पहरा की तरफ़ से। आज रात आपके खेत पर पाला पड़ने का डर है।', en: 'Hello Ramlal ji. Frost is feared on your field tonight.' },
  decided_at: '2026-12-13T16:30:04+05:30', ...more,
})
const week = [
  ['2026-12-13', 'CALL'], ['2026-12-12', 'QUIET'], ['2026-12-11', 'HEADS_UP'], ['2026-12-10', 'QUIET'],
  ['2026-12-09', 'QUIET'], ['2026-12-08', 'CALL'], ['2026-12-07', 'QUIET'],
].map(([evening, state]) => ({ evening, state, answer: null, outcome: null }))

const PAGES = {
  call: { night: night('CALL') },
  answered: { night: night('CALL', { answer: 'done' }) },
  heads: { night: night('HEADS_UP', { low: 3, advice: ['water_evening'], message: { kind: 'heads_up', hi: 'आज रात ठंड बढ़ सकती है।', en: 'Tonight could turn cold.' } }) },
  nursery: { night: night('CALL', { advice: ['water_evening', 'cover_nursery', 'no_hoeing'] }) },
  quiet: { night: night('QUIET', { low: 6, advice: [], message: null }) },
  stale: { night: night('STALE', { low: null, advice: [], message: null }) },
  waiting: { night: null },
  morning: { night: null, morning: { evening: '2026-12-13', answered: false } },
}

const row = (id, name, name_en, crop, state, more = {}) => ({
  id, name, name_en, crop, label: 'SIMULATED', state, probability: 0.62, low: 1, learning: false,
  linked: true, neighbour_linked: true, delivery: 'telegram', answer: null, reminded: false,
  neighbour_told: false, needs_helper: false, outcome: null, why, page: null, ...more,
})
const register = {
  evening: '2026-12-13',
  groups: {
    confirmed: [row('seed-fatehpur', 'रामलाल', 'Ramlal', 'vegetable', 'CALL', { answer: 'done' })],
    no_reply: [row('seed-sikar', 'सुनीता', 'Sunita', 'nursery', 'CALL', { linked: false, delivery: 'page_only', reminded: true, needs_helper: true })],
    heads_up: [row('seed-churu', 'भंवरलाल', 'Bhanwarlal', 'mustard', 'HEADS_UP', { probability: 0.31, low: 3 })],
    quiet: [row('seed-jalandhar', 'गुरमीत', 'Gurmeet', 'potato', 'QUIET', { probability: 0.04, low: 6, learning: true, delivery: 'none' })],
    no_data: [],
  },
  scoreboard: { SIMULATED: { nights: 24, calls: 5, heads_up: 3, sent: 5, opened: 4, confirmed: 3, neighbour_told: 1, outcomes: { hit: 3 } } },
  practice: [
    { started_at: '2026-12-17T19:02:11+05:30', night: 'fatehpur-2026-12-13', state: 'CALL', delivery: 'telegram', answer: 'done', neighbour_told: false, closed: true },
    { started_at: '2026-12-17T18:40:52+05:30', night: 'fatehpur-2026-12-13', state: 'CALL', delivery: 'telegram', answer: null, neighbour_told: true, closed: true },
  ],
}

const send = (res, status, body) => {
  res.writeHead(status, {
    'content-type': 'application/json', 'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type, x-pehra-helper', 'access-control-allow-methods': 'GET, POST',
  })
  res.end(JSON.stringify(body))
}

createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const [, page, token, action] = url.pathname.split('/')
  if (req.method === 'OPTIONS') return send(res, 204, {})
  if (page === 'tonight') {
    // #/tonight/unreachable acts as a phone with no network: open #/tonight/call first to keep a verdict.
    if (token === 'unreachable') return send(res, 503, { error: 'unreachable' })
    const found = PAGES[token]
    if (!found) return send(res, 404, { error: 'not found' })
    if (action === 'confirm') return send(res, 200, { answer: 'done', already: false })
    if (action === 'morning') return send(res, 200, { outcome: 'hit', already: false })
    return send(res, 200, { role: 'farmer', field, week, morning: null, ...found })
  }
  if (page === 'register') return send(res, 200, register)
  if (page === 'fields') {
    return send(res, 201, { id: 'f-new', page: 'http://localhost:5173/#/tonight/call', telegram: 'https://t.me/PehraWatchBot?start=call', neighbour_telegram: 'https://t.me/PehraWatchBot?start=call-n' })
  }
  send(res, 404, { error: 'not found' })
}).listen(8787, () => console.log('fixture API on http://localhost:8787'))
