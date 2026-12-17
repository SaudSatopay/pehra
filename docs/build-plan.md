# Pehra Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> Written on 17 December 2026 before the hackathon clock opened at 08:00 IST. Hackathon rules bar project work before the start, so this plan contains **no source code**. Tests are given by name and assertion in words; interfaces are given as names, inputs and outputs. The code is written after 08:00 IST.

**Goal:** A phone-first web app and AWS backend that decides each evening whether frost threatens one field, tells the farmer by Hindi voice, waits for one tap, and proves itself on real past nights.

**Architecture:** A pure Python decision engine with no AWS in it, tested against recorded forecasts and dated station readings. Thin Lambda handlers wrap it; EventBridge Scheduler starts the evening watch; Step Functions runs the confirm-remind-relay loop; a static React app renders the engine's output and a bundled replay.

**Tech Stack:** Python 3.13 (uv, pytest, moto, ruff, Powertools for AWS Lambda) · AWS CDK v2 in TypeScript · Lambda, API Gateway HTTP API, DynamoDB, EventBridge Scheduler, Step Functions, Polly, S3, Amplify Hosting, Secrets Manager, optional Location Service and Bedrock · React, TypeScript, Vite, pnpm, vitest, Playwright · Open-Meteo APIs · Telegram Bot API.

**Spec:** [docs/design.md](design.md). Read it first. Section numbers below refer to it.

## Morning checklist (before any task)

| | Who | Action |
|---|---|---|
| ☐ | You | Confirm it is after 08:00 IST on 17 Dec. |
| ☐ | You | Confirm the lead region and the name (design §14, items 1–2). Default: Shekhawati, "Pehra". |
| ☐ | You | Sign in to AWS; note which region it lets you use. Install the AWS command-line tool and set up credentials. |
| ☐ | You | Create a Telegram bot with @BotFather. Keep the token out of chat and out of the repo. |
| ☐ | You | Decide who phones the growers and who reads the Hindi (design §11). |
| ☐ | You | Check in on the event page; finish student verification. |

## Global Constraints

- No commit, scaffold or dependency install before 17 Dec 2026 08:00 IST. Commit at the end of every task, with honest timestamps.
- The engine imports nothing from AWS. Handlers contain no decision logic.
- Night window: 18:00 to 09:00 next day, computed in `Asia/Kolkata` regardless of the machine's time zone.
- Decision bands: CALL at probability ≥ 0.50; HEADS_UP at ≥ 0.20; otherwise QUIET. Forecast older than 12 hours or missing: STALE, no advice.
- Crop thresholds, exactly as design §6.2 step 5: vegetables and nursery 2°C; potato with green foliage 2°C; mustard flowering to pod fill 1°C; mustard vegetative −1°C; potato after foliage is cut, none.
- Forecast minimum: lowest 2 m air temperature of the night from Open-Meteo's default ("best match") model. Gap: forecast minimum minus station minimum on clear, calm nights. Field minimum: forecast minimum minus gap, at screen height. Leaf-level cooling lives only in the crop thresholds; never subtract it again.
- A field uses the nearest calibrated place within 40 km. Otherwise it is a new place: prior is the pooled mean and spread of all calibrated gaps, spread floored at 2°C; marked `learning`; capped at HEADS_UP unless the uncorrected forecast is within 2°C of the threshold. Gap on nights that are not clear and calm: 0.5°C. Low-lying fields add 1°C. *Changed during the build: each place learns a second gap for other nights, and the gap scales with the night's score (design, "What the build changed").*
- Truth for an outcome is a farmer's answer or a station reading. With neither, the outcome is `unknown` and is not counted.
- Practice runs (recorded night through the live pipeline): waits of 60 seconds instead of 3600; every message and screen labelled RECORDED with the date and अभ्यास; never touch real fields; never counted in the scoreboard; one per chat per 10 minutes.
- Clear night: mean cloud below 20%. Calm: mean wind below 7 km/h. *Changed during the build: 10 km/h, on the forecast's 10 m wind.*
- Sowing answers map to dates: before Dussehra, 10 October; between Dussehra and Diwali, 30 October; after Diwali, 18 November; unknown, the most sensitive stage. Mustard: vegetative to day 45, flowering to pod fill day 45–120, near harvest after. Potato: green foliage to day 100. Vegetables and nursery: at risk all winter.
- Hindi vocabulary is fixed by design §7: पाला, हल्की सिंचाई, नर्सरी, ढकना, टाट, पॉलीथिन, भूसा. The word कोहरा never appears.
- Farmer screens follow design §5.8: no scrolling, no menus, a button never changes its job, numbers of one or two digits, drawn pictures, no time limits, no voice input.
- Advice is only ever one or more of: `water_evening`, `cover_nursery`, `no_hoeing`. Smoke and sprays never appear anywhere.
- Voice is Hindi (Polly voice Kajal, neural, `ogg_opus`). Every visible string comes from a Hindi/English dictionary; no hard-coded strings in components.
- Every data view carries one of four labels: LIVE, RECORDED, HINDSIGHT, SIMULATED.
- Farmer screens: touch targets ≥ 56 px; contrast ≥ 7:1 for essentials; no typing; every label has audio; Tonight page JavaScript ≤ 150 KB gzipped.
- AWS region is configuration. No secret is ever committed. Open-Meteo is credited (CC BY 4.0).
- Art direction is design §9. No purple gradients, glass cards, emoji icons, stock photos or stock icon sets.
- Keep `docs/ai-tools.md` current: every AI tool used, for the writeup.

## Review Focus

Conditions the spec implies that are most likely to bite a real user. Each has a test in the task that owns it.

1. **The forecast service is down or returns gaps at 4:30 PM.** Expected: STALE, no advice, the helper sees "no data". (Task 4, Task 13)
2. **A field in a place with no history.** Expected: the wide prior, a "learning" mark, and no confident call from a thin estimate. (Task 3, Task 4)
3. **A farmer taps a button twice, or after the wait has timed out.** Expected: one confirmation recorded, a friendly reply, no error. (Task 15)
4. **The phone is offline or on a slow connection when Tonight opens.** Expected: the last verdict and its audio from cache, with its date shown. (Task 18)
5. **Code runs on a machine set to UTC.** Expected: the night is still 18:00–09:00 India time and "tonight" is the right date. (Task 2, Task 13)

## File structure

```
README.md  Makefile  LICENSE  .gitignore
docs/      design.md  build-plan.md  architecture.md  sources.md  ai-tools.md
engine/    pyproject.toml
  src/pehra/  models.py  night.py  gap.py  thresholds.py  decide.py  advice.py
              words.py  verdict.py  openmeteo.py  calibrate.py  replay.py
  data/       stations.csv  nights.toml  recorded/*.json
  tests/
backend/   handlers/  harvest.py  decide.py  speak.py  send.py  webhook.py  api.py  verdict.py
           tests/
infra/     bin/pehra.ts  lib/pehra-stack.ts  lib/night-watch.asl.ts  test/pehra-stack.test.ts
web/       src/cloth/    Cloth.tsx  sky.ts  dots.ts  thread.ts  Lantern.tsx
           src/screens/  Landing.tsx  OneNight.tsx  Tonight.tsx  Enrol.tsx  Register.tsx  Proof.tsx
           src/i18n/     hi.ts  en.ts  index.ts
           src/audio/    player.ts  earcon.ts
           src/data/replay/*.json   (written by the engine)
           src/api.ts  src/styles/tokens.css  public/fonts/  public/manifest.webmanifest  src/sw.ts
scripts/   fetch_recorded.py  make_audio.py  seed_fields.py
```

One responsibility per file. The engine is the only place decisions are made; `web/` renders what it is given.

## How every task runs

- [ ] Write the tests named in the task and watch them fail.
- [ ] Implement until they pass.
- [ ] Run the task's tests, then `make prove` (lint, types, all tests, `cdk synth` once infra exists).
- [ ] Commit with the message given.

---

## Phase 0: the first hour (Thu 08:00–09:00)

### Task 0: A clean start

**Files:** `README.md`, `LICENSE`, `.gitignore`, `Makefile`, `docs/ai-tools.md`, `docs/sources.md`.

- [ ] Check the clock, then `git init`. The first commit holds the two planning documents and the stubs above.
- [ ] You: create the public GitHub repository and push.
- [ ] You, with me: in AWS, try one Polly synthesis, one Bedrock Converse call (`apac.amazon.nova-lite-v1:0`), and creating an Amplify app. Record each result in `docs/sources.md` under "Account limits". These decide Tasks 11, 14 and the Bedrock switch.

**Done when:** the repository is public with a first commit after 08:00 IST, and the three account results are written down.
**Commit:** `chore: start Pehra with planning docs`

---

## Phase 1: the engine and its proof (Thu)

Everything here runs on a laptop with no AWS account.

### Task 1: Recorded data and the station table

**Files:** `scripts/fetch_recorded.py`, `engine/data/stations.csv`, `engine/data/nights.toml`, `engine/data/recorded/*.json`, `engine/src/pehra/openmeteo.py`, `engine/src/pehra/models.py`, tests.

**Produces:**
- `Hour`: time (India time), `t2m`, `dew_point`, `cloud`, `wind_kmh`, `rh`, `skin`; any value may be missing.
- `NightForecast`: `place_id`, `issued_at`, `hours`, `member_minima` (empty for recorded nights; ensembles are not archived), `source`.
- `StationNight`: `place_id`, `morning_of`, `minimum_c`, `source_url`, `kind` (reported or daily).
- `parse_previous_runs(json, place_id, evening) -> NightForecast` (the day-before forecast) and `parse_analysis(json, place_id, evening) -> NightForecast` (what happened).
- `load_stations() -> list[StationNight]` (reported frost nights) and `load_daily(place_id) -> list[StationNight]` (every night of a winter).

**Steps**
- [ ] Enter design §13 into `stations.csv`, re-opening each source. Drop any row whose source cannot be confirmed.
- [ ] Add `engine/data/daily/churu.csv` and `hisar.csv`: daily minimums for 1 Dec 2024 to 28 Feb 2025 from NOAA Global Summary of the Day (stations 42170 and 42131; files for 2024 and 2025). Convert from Fahrenheit, drop missing values (9999.9), keep the raw files beside them. If the December 2024 rows are absent, use what exists and say so in `docs/proof.md`.
- [ ] `nights.toml` lists the six replay nights of design §5.2 with place, coordinates, crop and label.
- [ ] `fetch_recorded.py` saves raw Open-Meteo responses (Previous Runs, Archive, Ensemble where available) for every station night and replay night. Raw files are committed unchanged.

**Tests**
- `test_every_station_row_has_a_source`: no empty `source_url`.
- `test_fatehpur_day_before_forecast_2026_12_13`: the parsed day-before minimum for the night of 13 Dec 2026 is within 0.3°C of 7.9. If it is not, stop and correct design §1 and §6.3 before going on.
- `test_missing_values_survive_parsing`: a response with gaps yields `Hour` records with missing fields, not an error.

**Commit:** `feat(engine): recorded forecasts and dated station readings`

### Task 2: The night and its character

**Files:** `engine/src/pehra/night.py`, tests.

**Produces:** `night_window(evening) -> (start, end)`; `radiative_score(hours) -> float` from 0 to 1; `is_clear_calm(hours) -> bool`.

**Tests**
- `test_window_is_india_time_under_utc`: with the process time zone forced to UTC, the window for 13 Dec is 18:00 on the 13th to 09:00 on the 14th, India time. (Review Focus 5)
- `test_clear_calm_night_scores_high`: cloud 0%, wind 4 km/h, humidity 40% scores above 0.8.
- `test_cloudy_night_scores_low`: cloud 90% scores below 0.2.
- `test_window_with_missing_hours`: fewer than 8 usable hours returns "not enough data", which Task 4 turns into STALE.

**Commit:** `feat(engine): night window and radiative score`

### Task 3: A place's memory

**Files:** `engine/src/pehra/gap.py`, tests.

**Produces:** `PlaceMemory`: `place_id`, `gap_clear_mean`, `gap_clear_sd`, `n`; `fit_memory(pairs) -> dict[place_id, PlaceMemory]` where a pair is a day-before `NightForecast` and its `StationNight`; `prior_memory(memories) -> PlaceMemory` (pooled across calibrated places, `n` 0); `nearest_memory(lat, lon, memories) -> PlaceMemory` (within 40 km, else the prior); `forecast_error_sd(pairs) -> float` (typical day-before error, forecast against analysis).

**Tests**
- `test_prior_is_pooled_and_wide`: the prior's mean equals the mean of the fitted places' gaps, its spread is at least 2.0, and `n` is 0. (Review Focus 2)
- `test_fatehpur_gap_from_december_2024`: fitted on the three December 2024 Fatehpur nights, the mean gap is between 7.5 and 9.0.
- `test_only_clear_calm_nights_are_used`: a cloudy pair does not change the clear-night gap.
- `test_far_field_gets_the_prior`: a field 200 km from any fitted place gets the prior.

**Commit:** `feat(engine): per-place gap memory`

### Task 4: The decision

**Files:** `engine/src/pehra/thresholds.py`, `engine/src/pehra/decide.py`, tests.

**Consumes:** Tasks 1–3.

**Produces:**
- `Field`: `id`, `name`, `lat`, `lon`, `crop` (vegetable, mustard, potato, nursery), `sown` (before_dussehra, dussehra_diwali, after_diwali, unknown), `low_lying`, `place_id`.
- `threshold_for(field, on_date) -> float | None`.
- `Estimate`: `forecast_min`, `gap_used`, `mean`, `sd`, `score`.
- `Decision`: `state` (CALL, HEADS_UP, QUIET, STALE, NOT_AT_RISK), `probability`, `estimate`, `threshold`, `learning` (true when the place has no history), `trace` (ordered lines, each with a rule id and a reason in Hindi and English).
- `decide(forecast, field, memory, now) -> Decision`.

**Tests**
- `test_fatehpur_2026_12_13_is_a_call`: memory fitted on 2024 only, vegetables, the recorded day-before forecast: state CALL, estimate mean within 1.5°C of the station's 0.1.
- `test_mild_night_is_quiet`: the mild replay night gives QUIET.
- `test_stale_forecast_gives_no_advice`: `issued_at` 13 hours before `now` gives STALE and an empty advice list. (Review Focus 1)
- `test_new_place_is_marked_learning`: no history sets `learning` true, and a forecast minimum of 6°C for vegetables gives HEADS_UP at most. (Review Focus 2)
- `test_new_place_can_call_when_forecast_is_near_threshold`: no history, forecast minimum 3.5°C, vegetables: CALL is allowed.
- `test_gap_is_not_applied_twice`: with a gap of 0 and a forecast minimum of 2.0°C, the estimate mean is 2.0, not lower.
- `test_cloudy_night_uses_small_gap`: at Fatehpur with 90% cloud the gap used is 0.5, not 8.
- `test_recorded_night_needs_no_ensemble`: empty `member_minima` still yields a spread, from the gap's spread and `forecast_error_sd`.
- `test_cut_potato_is_not_at_risk`: potato sown before Dussehra, evaluated in late January, gives NOT_AT_RISK.
- `test_mustard_stage_by_date`: mustard sown before Dussehra has threshold −1°C on 15 November and 1°C on 15 December.
- `test_unknown_sowing_uses_most_sensitive_stage`: mustard with sowing unknown has threshold 1°C on any winter date.
- `test_bands`: probabilities 0.19, 0.20, 0.49, 0.50 map to QUIET, HEADS_UP, HEADS_UP, CALL.
- `test_trace_explains_itself`: the trace names the forecast minimum, the gap, the threshold and the band, in both languages.

**Commit:** `feat(engine): crop-aware frost decision with trace`

### Task 5: Advice and words

**Files:** `engine/src/pehra/advice.py`, `engine/src/pehra/words.py`, tests.

**Produces:** `advice_for(field, on_date, watered_yesterday) -> list[AdviceId]`; `message(decision, field, kind, lang) -> Message` with `text` and `ssml`, where `kind` is call, repeat, heads_up, neighbour, morning or thanks.

**Tests**
- `test_only_three_actions_exist`: the set of all possible advice ids is exactly the three in Global Constraints.
- `test_no_smoke_or_spray_words`: no template in either language contains the words for smoke, acid, thiourea or sulphur.
- `test_fog_word_is_never_used`: no Hindi template contains कोहरा.
- `test_spoken_low_is_at_most_two_digits`: the low is rounded to a whole number before it is spoken or shown.
- `test_second_night_drops_watering`: `watered_yesterday` true removes `water_evening` and keeps `cover_nursery`.
- `test_call_message_carries_the_low`: the Hindi call text contains the rounded expected low and the farmer's name.
- `test_ssml_is_valid`: the output parses as XML and uses only `speak`, `break`, `prosody` and `lang`.

**Commit:** `feat(engine): advice table and Hindi and English messages`

### Task 6: Calibration and the out-of-time test

**Files:** `engine/src/pehra/calibrate.py`, `engine/src/pehra/verdict.py`, `docs/proof.md` (generated), tests.

**Produces:** `evaluate(train_before, test_from) -> Evaluation` (per test night: place, forecast minimum, estimate, station minimum, decision, outcome); `classify(state, frost_observed) -> outcome` (hit, miss, false_alarm, correct_quiet, unknown); `write_proof(evaluation) -> proof.json` and `docs/proof.md`.

**Tests**
- `test_train_2024_test_2026`: trained on nights before 1 Jan 2026, the December 2026 Fatehpur nights are evaluated without their own readings in the fit.
- `test_classify`: CALL with frost is a hit; QUIET with frost is a miss; CALL without frost is a false alarm; QUIET without is a correct quiet; no observation is unknown.
- `test_the_known_miss_is_reported`: the Jalandhar night of 12 Jan 2026 appears in the evaluation as a miss.
- `test_every_night_backtest_counts_all_four_outcomes`: run over the daily Churu and Hisar files, every night lands in exactly one of hit, miss, false alarm, correct quiet or unknown, and the four counts plus unknown equal the number of nights.
- `test_scoreboard_parts_are_separate`: `proof.json` has three keys, `reported_nights`, `every_night` and `live`, and no night appears in two of them.
- `test_frost_observed_rule`: for station truth, frost is observed when the station minimum is at or below the crop threshold used for that field.

**Done when:** `docs/proof.md` states the numbers as they came out, including any that hurt, and says the every-night test is one mild winter at two stations.
**Commit:** `feat(engine): out-of-time evaluation and proof`

### Task 7: Replay bundles

**Files:** `engine/src/pehra/replay.py`, `web/src/data/replay/*.json`, tests.

**Produces:** `build_replay(night_id) -> dict` with: `id`, `place`, `label`, `evening`, `crop`, `hours` (time, forecast, estimate, low, high, cloud, wind), `station` (value, time, source_url), `decision` (state, probability, threshold, call_time, trace), `message` (hi, en, audio path), `outcome`, `sources`.

**Tests**
- `test_all_six_nights_build`.
- `test_hindsight_night_is_labelled`: the January 2023 bundle has label HINDSIGHT and no day-before forecast line.
- `test_bundle_matches_engine`: the decision inside the Fatehpur bundle equals `decide()` run on the same inputs.

**Commit:** `feat(engine): replay bundles for the web app`

**Thursday is done when:** `make prove` passes, `docs/proof.md` exists, and six JSON bundles are in `web/src/data/replay/`.

---

## Phase 2: the cloth and the replay (Thu evening to Fri midday)

Use the `frontend-design` and `impeccable` skills for every screen. Check each at 360 x 740 with Playwright screenshots before calling it done.

### Task 8: Web foundation

**Files:** `web/` scaffold, `src/styles/tokens.css`, `src/i18n/*`, `src/audio/player.ts`, `src/audio/earcon.ts`, `public/fonts/`.

**Produces:** `t(key, lang)`; `useLang()`; `play(clipId)`; `earcon()`; colour and type tokens from design §9.

**Tests**
- `test_every_key_exists_in_both_languages`.
- `test_no_literal_strings_in_screens`: a lint rule or test that fails on text literals in `src/screens`.
- `test_player_never_autoplays_without_a_tap`.

**Commit:** `feat(web): tokens, fonts, two languages, audio`

### Task 9: The cloth

**Files:** `web/src/cloth/*`.

**Produces:** `<Cloth hour verdict frostLevel />`, `<Lantern lit />`, `skyColour(hour)`, `dotLattice(seed, rows, cols)`, `stitchPath(points)`.

**Tests**
- `test_sky_colour_endpoints`: 17:30 is in the Geru family; 03:00 is Kajal; 07:00 is ash-blue.
- `test_lattice_is_deterministic_for_a_seed`.
- `test_reduced_motion_renders_final_state`.
- Screenshots: safe night, frost night, dawn, each at 360 x 740 and 1280 x 800.

**Done when:** the frost night looks like dyed cloth with knotted dots, not like a chart on a gradient. Compare against reference photographs of bandhani before accepting.
**Commit:** `feat(web): the bandhani night cloth`

### Task 10: One Night

**Files:** `web/src/screens/OneNight.tsx`.

**Consumes:** bundles from Task 7; Task 9.

**Tests**
- `test_scrubber_drives_hour`: dragging to 05:30 shows that hour's values.
- `test_call_marker_plays_message_on_tap`.
- `test_label_is_always_visible`: RECORDED or HINDSIGHT shows for every night.
- `test_keyboard_and_screen_reader`: the scrubber is operable by keys and announces time and temperature.

**Commit:** `feat(web): replay a real night`

### Task 11: Landing and Proof

**Files:** `web/src/screens/Landing.tsx`, `Proof.tsx`.

**Tests**
- `test_headline_numbers_come_from_proof_json`: the headline is not typed by hand.
- `test_one_primary_button`.
- `test_limits_section_present`: every limit in design §10 appears.

- [ ] Deploy the static site to Amplify Hosting. If Amplify is blocked, serve it through API Gateway in Task 12 and note it.

**Friday midday is done when:** a public link opens the landing page on a phone and replays a night with sound.
**Commit:** `feat(web): landing and proof pages`

---

## Phase 3: the live watch on AWS (Fri afternoon to Sat midday)

Look up current CDK, Powertools, Step Functions and Telegram documentation before writing against them.

### Task 12: The stack

**Files:** `infra/*`.

**Produces:** one stack with the table, bucket, HTTP API, seven functions, two schedules (16:30 and 08:30, `Asia/Kolkata`), the state machine and the secret reference; outputs for the API URL and bucket. The state machine takes `wait_seconds` and `practice` in its input, so the same definition serves live and practice runs. Every handler takes its clock from the event (`now`), falling back to the real time.

**Tests** (CDK assertions)
- `test_wait_comes_from_input`: both waits read `wait_seconds` from the run's input; the default passed by the evening watch is 3600.
- `test_schedules_use_india_time`.
- `test_table_is_on_demand`.
- `test_no_function_has_wildcard_iam`.
- `test_state_machine_has_two_waits_with_timeout_catch`: two task-token waits, each catching `States.Timeout`.

**Commit:** `feat(infra): Pehra stack`

### Task 13: Evening watch

**Files:** `backend/handlers/harvest.py`, `decide.py`, tests with moto.

**Table keys:** `FIELD#<id>` / `META`; `FIELD#<id>` / `NIGHT#<date>`; `PLACE#<id>` / `MEMORY`; `TOKEN#<token>` / `FIELD`; `CHAT#<chat_id>` / `FIELD#<id>`.

**Tests**
- `test_snapshot_is_stored_unchanged`: the S3 object equals the fetched bytes.
- `test_fetch_failure_marks_every_field_stale`. (Review Focus 1)
- `test_tonight_is_india_date_under_utc`. (Review Focus 5)
- `test_call_starts_one_run_per_field`.
- `test_rerun_same_evening_is_idempotent`: a second invocation does not start a second run.
- `test_seed_fields_are_marked_simulated`: `scripts/seed_fields.py` writes about eight fields at the replay places with `label` SIMULATED; a field created through `POST /fields` gets LIVE.
- `test_practice_run_uses_recorded_snapshot`: an event with `practice` true and a night id reads that night's stored forecast, sets `now` to that evening, writes under `PRACTICE#<chat_id>` keys only, and starts a run with `wait_seconds` 60.
- `test_practice_never_writes_a_real_field`.

**Commit:** `feat(backend): evening harvest and decision`

### Task 14: Voice

**Files:** `backend/handlers/speak.py`, `scripts/make_audio.py`, tests.

**Tests**
- `test_polly_request`: voice Kajal, engine neural, language `hi-IN`, format `ogg_opus`, text type SSML.
- `test_same_message_reuses_its_clip`: identical SSML maps to the same S3 key.
- `test_label_clips_cover_the_dictionary`: `make_audio.py` produces one clip per Hindi key marked as spoken.

**Commit:** `feat(backend): Hindi voice with Polly`

### Task 15: Telegram and the confirmation loop

**Files:** `backend/handlers/send.py`, `webhook.py`, `infra/lib/night-watch.asl.ts`, tests.

**Flow:** speak, send and wait (60 minutes), on timeout remind and wait (60 minutes), on timeout tell the neighbour, close.

**Tests**
- `test_send_voice_then_buttons`.
- `test_tap_resumes_the_waiting_run`.
- `test_double_tap_records_once`. (Review Focus 3)
- `test_tap_after_timeout_is_thanked_not_errored`. (Review Focus 3)
- `test_webhook_rejects_a_wrong_secret`.
- `test_neighbour_is_told_only_after_two_timeouts`.
- `test_start_link_ties_chat_to_field`: `/start <token>` stores the chat against the field as farmer or neighbour, according to the token.
- `test_unlinked_farmer_gets_page_only_delivery`: a CALL for a field with no chat records delivery `page_only`, sends nothing, and shows on the register as "not linked".
- `test_unlinked_neighbour_falls_to_helper`: after two timeouts with no neighbour chat, the night is flagged for the helper and no send is attempted.
- `test_demo_command_starts_one_practice_run`: `/demo` starts a practice run for the sender's own chat.
- `test_demo_is_rate_limited`: a second `/demo` from the same chat within 10 minutes gets a polite "try again in a few minutes" and starts nothing; so does any `/demo` past the daily cap.
- `test_practice_messages_carry_the_label`: every practice message text contains RECORDED, the night's date and अभ्यास.

**Commit:** `feat(backend): Telegram voice note and confirm, remind, relay`

### Task 16: API and the morning

**Files:** `backend/handlers/api.py`, `verdict.py`, tests.

**Routes:** `GET /tonight/{token}`; `POST /tonight/{token}/confirm`; `POST /tonight/{token}/morning`; `POST /fields`; `GET /register`; `GET /register/public` (seed and practice fields only, read-only, no key); `GET /proof`. `POST /fields` and `GET /register` need the helper key.

**Tests**
- `test_unknown_token_is_404_without_detail`.
- `test_confirm_from_page_and_from_telegram_agree`.
- `test_morning_answer_sets_outcome`.
- `test_no_answer_and_no_station_is_unknown`: the verdict never falls back to Pehra's own estimate.
- `test_public_register_shows_no_live_field`.
- `test_register_groups`: called and confirmed, called with no reply, heads-up, quiet.
- `test_helper_routes_need_the_key`.

**Commit:** `feat(backend): API and morning verdict`

### Task 17: Tonight, Enrol, Register

**Files:** `web/src/screens/Tonight.tsx`, `Enrol.tsx`, `Register.tsx`, `src/api.ts`.

**Tests**
- `test_tonight_needs_no_scroll_at_360x740`: the page does not scroll at all at that size; the verdict, listen button and confirm button are all visible.
- `test_confirm_button_becomes_a_stamp`: after a tap the button is gone and a non-interactive stamp is in its place.
- `test_listen_and_done_have_drawn_pictures`: neither control is a bare symbol.
- `test_frost_and_safe_states_differ_in_word_shape_and_colour`.
- `test_enrol_has_no_text_input_for_the_farmer_steps`.
- `test_sown_choices_are_festival_anchors`.
- `test_why_shows_the_trace`.
- Screenshots of every state at 360 x 740.

**Saturday midday is done when:** a real phone sends `/demo` to the deployed bot, receives the labelled voice note, the tap shows up on the public register, and the Step Functions run is visible in the console.
**Commit:** `feat(web): the farmer's page, enrolment and the register`

---

## Phase 4: finish and submit (Sat afternoon to Sun 18:00)

### Task 18: The phone and low-literacy pass

**Files:** `web/src/sw.ts`, touch-ups across `web/`.

**Tests**
- `test_offline_tonight_shows_last_verdict_with_its_date`. (Review Focus 4)
- `test_every_farmer_label_has_audio`.
- `test_contrast_of_essentials_is_at_least_7`.
- `test_tonight_bundle_under_150kb`.

- [ ] You: a Hindi speaker reads every message aloud; fix what sounds wrong.
- [ ] Try the Tonight page on a real low-end Android phone outdoors.

**Commit:** `feat(web): offline, audio everywhere, sunlight contrast`

### Task 19: The repository as a judge sees it

**Files:** `README.md`, `docs/architecture.md`, `docs/sources.md`, `docs/ai-tools.md`.

- [ ] README in the order of design §12. The scoreboard is copied from `docs/proof.md`, never typed.
- [ ] "Where AWS fits": one line per service, with a screenshot of the state machine run.
- [ ] Limits, sources, AI tools.
- [ ] `make prove` green from a fresh clone.

**Commit:** `docs: README, architecture, limits, sources`

### Task 20: Video, writeup, submission

- [ ] Sat evening: record against the deployed system, following design §12. Captions in English. Chapters in the description, with everything simulated listed.
- [ ] Sun morning: re-record weak sections. Keep it under 3:00. Upload to YouTube and open it in a signed-out browser.
- [ ] Writeup; Builder Center post.
- [ ] You: submit by **Sunday 18:00 IST**. Tag the release.

## If we fall behind, cut in this order

1. Amazon Location Service (use open map tiles).
2. Bedrock rewording.
3. The Enrol screens' polish (seed fields with `scripts/seed_fields.py`).
4. The register's map.
5. The morning question.

Never cut: the replay, the Tonight page, the voice note, the confirm-remind-relay loop, the engine's tests, the limits section.

## Self-review notes

- Spec coverage: §5 screens map to Tasks 10, 11, 17; §6 to Tasks 2–6; §7 to Tasks 5 and 14; §8 to Tasks 12–16; §9 to Tasks 8–9; §10 to Tasks 11 and 19; §11 and §12 to Tasks 18–20; §13 to Task 1.
- Design §6.2 step 11 (a new station reading updates the memory) is served by re-running `fit_memory` in Task 6; there is no live entry screen for readings, by choice.
- Amazon Location Service is used in Task 17's Enrol map if the account allows; otherwise the cut above applies.
- A reviewer read the design before this plan was finished and raised six questions. Five are settled in design §2 (scope and priority), §5.4 (linking), §5.5 (who can see the register), §5.7 (practice runs and seed fields), §6.2 (what the gap is) and §6.3 (the three-part scoreboard). The sixth, region and AWS account, is yours to answer in the morning checklist.
