/* Every label a farmer's screen says aloud. Each gets a recorded Hindi clip, made by
   scripts/make_audio.py from spoken.hi.json; until a clip exists, the phone reads the words.
   The names of the places Pehra knows are spoken too, under place.<id>. */

import type { Key } from './strings'

export const SPOKEN: Key[] = [
  'farmer.say.CALL', 'farmer.say.HEADS_UP', 'farmer.say.QUIET', 'farmer.say.NOT_AT_RISK',
  'farmer.say.STALE', 'farmer.say.waiting',
  'farmer.advice.water_evening.say', 'farmer.advice.cover_nursery.say', 'farmer.advice.no_hoeing.say',
  'farmer.stamp.done', 'farmer.stamp.cannot', 'farmer.morning.ask', 'farmer.morning.thanks',
  'farmer.tap_failed', 'farmer.loading', 'farmer.missing', 'farmer.offline', 'farmer.not_connected',
  'farmer.open_practice', 'lang.hindi', 'farmer.offline.old', 'page.broken',
  'crop.vegetable', 'crop.mustard', 'crop.potato', 'crop.nursery',
  'enrol.here', 'enrol.here.denied', 'enrol.done', 'enrol.back',
  'enrol.sown.before_dussehra', 'enrol.sown.dussehra_diwali', 'enrol.sown.after_diwali', 'enrol.sown.unknown',
]
