/* The shape of the files the engine writes into src/data. */

export type State = 'CALL' | 'HEADS_UP' | 'QUIET' | 'STALE' | 'NOT_AT_RISK'
export type Outcome =
  | 'hit' | 'miss' | 'false_alarm' | 'correct_quiet'
  | 'heads_up_frost' | 'heads_up_clear' | 'unknown' | 'not_scored'
export type DataLabel = 'RECORDED' | 'HINDSIGHT'
export type Crop = 'vegetable' | 'potato' | 'mustard' | 'nursery'
export type Advice = 'water_evening' | 'cover_nursery' | 'no_hoeing'

export type ReplayHour = {
  time: string
  forecast: number | null
  analysis: number | null
  estimate: number | null
  low: number | null
  high: number | null
  cloud: number | null
  wind: number | null
  rh: number | null
}

export type TraceLine = { rule: string; en: string; hi: string }

export type Replay = {
  id: string
  label: DataLabel
  evening: string
  morning: string
  place: { id: string; name_en: string; name_hi: string; state: string; lat: number; lon: number }
  crop: Crop
  farmer: { name: string; name_en: string; simulated: boolean }
  story: { en: string; hi: string; url: string }
  knowledge: { until: string; nights: number; learning: boolean }
  hours: ReplayHour[]
  decision: {
    state: State
    probability: number | null
    threshold: number | null
    call_time: string | null
    stage: string | null
    learning: boolean
    estimate: { forecast_min: number; gap_used: number; mean: number; sd: number; score: number } | null
    summary: { mean_cloud: number; mean_wind: number; rh_evening: number | null; rh_peak: number | null; min_time: string } | null
    trace: TraceLine[]
  }
  plain_forecast_rule: 'CALL' | 'QUIET' | null
  advice: Advice[]
  message: { kind: string; hi: string; en: string; ssml: string; audio: string } | null
  station: {
    value: number
    morning_of: string
    series: string
    source_url: string
    others: { value: number; series: string; source_url: string }[]
  } | null
  first_run: { run_on: string; state: State; estimate_mean: number; outcome: Outcome } | null
  outcome: Outcome
  sources: string[]
}

export type ReplayIndexEntry = {
  id: string
  place_en: string
  place_hi: string
  evening: string
  label: DataLabel
  crop: Crop
  state: State
  outcome: Outcome
  story_en: string
  story_hi: string
}

export type ProofNight = {
  place_id: string
  evening: string
  morning_of: string
  forecast_min: number
  estimate_mean: number
  estimate_sd: number
  gap_used: number
  station_min: number
  state: State
  probability: number
  outcome: Outcome
  baseline_state: State
  baseline_outcome: Outcome
  learning: boolean
  series: string
  source_url: string
}

export type Counts = Partial<Record<Outcome, number>>

export type Proof = {
  method: {
    danger_temperature_c: number
    fog_starts_rh: number
    fog_full_rh: number
    trained_before: string
  }
  headline: ProofNight
  tally: {
    nights: number
    frost_nights: number
    pehra_called: number
    pehra_heads_up: number
    pehra_missed: number
    plain_called: number
    clear_nights: number
    false_alarms: number
    plain_false_alarms: number
  }
  overshoot: { place_id: string; morning_of: string; estimate_mean: number; station_min: number }
  memories: Record<string, {
    gap_clear_mean: number; gap_clear_sd: number; n: number
    gap_other_mean: number; gap_other_sd: number; n_other: number
  }>
  places: Record<string, { name_en: string; name_hi: string }>
  reported_nights: { counts: Counts; baseline_counts: Counts; nights: ProofNight[] }
  first_run: {
    run_on: string
    counts: Counts
    nights: ProofNight[]
    changed: (ProofNight & { state_now: State; outcome_now: Outcome; estimate_now: number })[]
    frost_calls_unchanged: boolean
    changed_error_range: [number, number] | null
  }
  second_thermometer_reads_lower_by: number[]
  every_night: { places: string[]; period: string; counts: Counts; baseline_counts: Counts; nights: ProofNight[] }
  live: { since: string | null; counts: Counts; nights: ProofNight[] }
}
