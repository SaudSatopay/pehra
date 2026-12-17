# Submission kit

Drafts for the video, its description, the writeup and the Builder Center post, and the checklist for the last day. Everything marked ⟨…⟩ can only be filled in after deploying.

## Before recording

1. Deploy, following "Deploy it" in the README. Note the stack's `SiteUrl`.
2. In Telegram, open the bot and send `/demo`. Check that the voice note plays, the reminder comes a minute later, and the neighbour's message a minute after that.
3. Open the Step Functions console on the run `/demo` started, and keep its graph view ready.
4. Put the live link into the README, replace its **Status** paragraph, and add a screenshot of that run's graph as `docs/img/step-functions.png` under "Where AWS fits".
5. On a phone, open `⟨SiteUrl⟩/#/tonight/practice`, and the first page `⟨SiteUrl⟩/#/`: it now shows "The night watch, on AWS".

## The video (under 3:00)

Captions in English throughout; the Hindi on screen is translated in the captions.

| Time | On screen | Said (or captioned) |
|---|---|---|
| 0:00 | The first page: "The forecast said 7.9°C. The thermometer read 0.1°C." | On the night of 13 December, the forecast for Fatehpur in Rajasthan said 8 degrees. By morning it was zero. Forecasts here run warm on clear, still winter nights, and a vegetable crop dies at 2. |
| 0:20 | A phone: the Telegram voice note arrives and plays | Pehra keeps watch over one field at a time. At 4:30 it reads the forecast, corrects it by what this place's thermometer has done on nights like this, and decides. Tonight: frost. The farmer hears it in Hindi before sunset. |
| 0:45 | The farmer's page: tap सुनिए, then सिंचाई, then कर दिया; the stamp | The page is for someone who may not read. Every button speaks. One picture, one word, one big button. One tap, and the watch goes on. |
| 1:05 | The phone in airplane mode: the page still opens with yesterday's news | With no signal, the last warning and its voice note are still on the phone. |
| 1:15 | `/demo` in Telegram: no tap; a minute later the reminder; then the neighbour's message | If nobody taps, Pehra reminds them. If still nobody, it tells a neighbour. (This run uses one-minute waits; a real night waits an hour each.) |
| 1:35 | The helper's register, with a field's reasons opened | A helper sees every field tonight and why each decision was made. |
| 1:50 | The replay of 13 December: press "Play the night", the threads sew down, the lantern lights | Does it work? Pehra learned each place only from readings before 2026, then faced every night of 2026 with a thermometer reading. |
| 2:05 | The proof page: the scoreboard, then the wrong nights | On the cold nights the papers reported, frost came 11 times: Pehra called 10 and gave a heads-up on the other; a plain forecast rule called 2. On every night of one mild winter it did worse: of 9 frost nights it called 2, warned on 3 and missed 4, where the plain rule called none. Here is every night it got wrong. |
| 2:20 | The Step Functions graph of the `/demo` run; the AWS section of the first page | It runs on AWS: EventBridge Scheduler wakes it, Lambda decides, Step Functions waits for the tap, Polly speaks Hindi, DynamoDB keeps every night and its reasons. One CDK stack. |
| 2:45 | The limits on the first page; the link | The farmers shown are simulated, and the test rests on 21 nights. The code, the data and every number are open. |

Read the numbers off the proof page when recording; they are generated, and the script must not drift from them.

## YouTube description

> Pehra (पहरा) is a night watch that calls farmers before the frost: a Hindi voice note on Telegram before sunset, a page that speaks, one tap to confirm, and a neighbour told if nobody answers. Built on AWS for Winter Hacks 2026 (WeMakeDevs × AWS Builder Center).
>
> 0:00 The night the forecast was 8 degrees wrong
> 0:20 The farmer's phone
> 1:15 Reminder, then the neighbour
> 1:35 The helper's register
> 1:50 Does it work? The replay and the proof
> 2:20 Where AWS fits
> 2:45 Limits
>
> Simulated in this video: every farmer named (Ramlal ji and the others) is made up; the Telegram run is a practice run of the recorded night of 13 December 2026, with one-minute waits instead of an hour.
>
> Code and data: https://github.com/SaudSatopay/pehra · Live site: ⟨SiteUrl⟩

## Writeup

**The problem.** On clear, still winter nights in the Shekhawati region of Rajasthan, the forecast runs several degrees warm. On 13 December 2026 it said 7.9 °C for Fatehpur; the thermometer read 0.1 °C. Frost kills vegetables at about 2 °C. Official frost warnings name a whole state or division, often after the first frost, and the district farm-weather units were closed in 2024. Many of the growers who lose a crop cannot read a long advisory.

**What we built.** Pehra watches one field at a time. At 4:30 every evening it reads the forecast, corrects it by the gap that place's thermometer has shown on similar nights, and decides from the crop's danger point whether to call, give a heads-up or stay quiet. A call is a Hindi voice note on Telegram and a page made for someone who may not read: one word, a drawing of tonight's sky, buttons that speak, one tap to confirm. No tap brings a reminder, then a message to a neighbour. The next morning it asks whether frost fell and grades the night. Plain, tested code makes every decision; no language model decides anything.

**Does it work.** Taught only from readings before 2026, Pehra was run on the 21 nights of 2026 with a dated thermometer reading. Frost came on 11: Pehra called 10 and gave a heads-up on 1; a plain forecast rule called 2. Those nights were picked by newspapers for being cold. On every night of one mild winter at two stations, which nobody picked, it did worse: of 9 frost nights it called 2, warned on 3 and missed 4, where the plain rule called none. The proof page lists every night, including the wrong ones, and keeps the first run beside the second.

**Where AWS fits.** EventBridge Scheduler starts the evening watch and the morning count on India time. Seven Python Lambda functions (with Powertools for AWS Lambda) harvest, decide, speak, send, take Telegram's taps, serve the site's API and grade the night. Step Functions runs one confirmation loop per warned field, waiting for the tap with a task token. Polly speaks Hindi (Kajal, neural) as voice notes. DynamoDB keeps fields, nights and their reasons; S3 keeps every forecast exactly as fetched, and the voice notes. API Gateway serves the API and the webhook, Amplify Hosting the site, Secrets Manager the token. All of it is one CDK stack with tests.

**AI tools used.** Claude Code (Claude Fable 5.2, then Claude Opus 5.5) for research, the design and plan, the code, tests and documentation. Listed in `docs/ai-tools.md`.

## Builder Center post (outline)

1. The night the forecast was 8 degrees wrong, and why a district warning does not help one field.
2. A gap, not a model: learning each place's error from day-before forecasts and dated thermometer readings.
3. What broke: the first full test raised five false alarms on foggy nights; the fog rule, and why its lower count is not an independent test.
4. Step Functions as a patient watchman: task tokens, an hour's wait, a reminder, a neighbour.
5. Designing for a farmer who may not read: every control speaks, one word, 7:1 contrast against the cloth, offline.
6. What it cost to run: ⟨measured after a week of evenings: Lambda, Step Functions transitions, Polly characters, DynamoDB⟩.
7. Limits.

## Last day

- [ ] Hindi speaker has read every message aloud; corrections made.
- [ ] Tested on a cheap Android phone outdoors.
- [ ] Video under 3:00, uploaded, and opens in a signed-out browser.
- [ ] README: live link, video link, Step Functions screenshot, Status paragraph replaced.
- [x] Repository public: https://github.com/SaudSatopay/pehra (17 December 2026).
- [ ] Release tagged.
- [ ] Submitted before the cutoff (confirm the exact time on the event's Discord).
