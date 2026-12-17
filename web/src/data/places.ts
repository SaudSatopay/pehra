import placesJson from './places.json'

export type Place = { id: string; name_en: string; name_hi: string; lat: number; lon: number }

/** Every place Pehra knows, west to east: villages a helper can pick at enrolment. */
export const PLACES = placesJson as Place[]
