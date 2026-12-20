# Submission kit

Drafts for the video, its description, the writeup and the Builder Center post, and the checklist for the last day. Everything marked ⟨…⟩ can only be filled in after deploying.

## Before recording

1. ~~Deploy~~ Done 20 December 2026: the stack is in ap-south-1, the site is at https://main.dhz2g5dnq18y0.amplifyapp.com.
2. In Telegram, open the bot and send `/demo`. Check that the voice note plays, the reminder comes a minute later, and the neighbour's message a minute after that.
3. Open the Step Functions console on the run `/demo` started, and keep its graph view ready.
4. Put the live link into the README, replace its **Status** paragraph, and add a screenshot of that run's graph as `docs/img/step-functions.png` under "Where AWS fits".
5. On a phone, open `https://main.dhz2g5dnq18y0.amplifyapp.com/#/tonight/practice`, and the first page `https://main.dhz2g5dnq18y0.amplifyapp.com/#/`: it now shows "The night watch, on AWS".

## The video (under 3:00)

Record the desktop at 1920x1080 in Chrome, full screen, with the page zoom at 100%. Record the phone with its own screen recorder (or scrcpy), portrait. Speak the voice-over in English, slowly; put English captions on everything, and translate the Hindi on screen in the captions. Read every number off the live pages while recording: they are generated, and the script must not drift from them.

| Time | On screen | Voice-over |
|---|---|---|
| 0:00 | **Desktop, the first page, top.** Hold on the headline "The forecast said 7.9°C. The thermometer read 0.1°C." | On the night of the 13th of December, the forecast for Fatehpur, in Rajasthan, said 7.9 degrees. At dawn, the thermometer read 0.1. Vegetables are hurt at 2. |
| 0:12 | **Scroll slowly into the night film.** The forecast line draws, then Pehra's estimate drops below it with its range. | Forecasts here run warm on clear, still winter nights. Pehra knows by how much, place by place, from the thermometer's own record. Here that gap is 6.4 degrees, so Pehra's estimate is 1.5, give or take 1.8. |
| 0:30 | **Keep scrolling to 5:30 PM.** Press play on the voice note; let 4 seconds of the Hindi play. | That is below the danger line, so at half past five, before dark, Pehra calls. A voice note in Hindi tells the farmer what to do. |
| 0:42 | **Scroll to dawn.** Frost grows on the seedlings; the saffron 0.1°C is marked. Stop scrolling for 2 seconds. | And at dawn, frost: 0.1 degrees, 7.8 below the forecast. |
| 0:50 | **Phone, Telegram.** The `/demo` voice note arrives with its two buttons; tap play. | This is what the farmer gets: a voice note in Hindi on Telegram, no reading needed. |
| 1:02 | **Phone, the farmer's page** (`#/tonight/practice`). Tap सुनिए, then सिंचाई, then the big कर दिया; the "watch goes on" note appears. | The page is made for someone who may not read. One word, pictures, and every button speaks. One tap says the work is done. |
| 1:18 | **Phone in airplane mode.** Open the page again: it shows the last warning with its date. | With no signal, the last warning and its voice note are still on the phone. |
| 1:26 | **Telegram, `/demo` with no tap.** Cut from the reminder (one minute later) to the neighbour's message (a minute after that). | If nobody taps, Pehra reminds them. If still nobody, it tells a neighbour. In this practice run the waits are one minute; on a real night, an hour each. |
| 1:42 | **Desktop, the helper's register**, one field's reasons opened. | A helper sees every field tonight, and why each decision was made. |
| 1:52 | **The proof page.** Scroll from the scoreboard to the chart of all 21 nights on one temperature scale. | Does it work? Pehra learned each place only from readings before 2026, then faced every night of 2026 that has a thermometer reading. On the 11 frost nights the papers reported, it called 10 and gave a heads-up on the other. A plain forecast rule called 2. |
| 2:10 | **Scroll on to the every-night test and the list of wrong nights.** | It is weaker on ordinary nights: over one whole mild winter, of 9 frost nights it called 2, warned on 3 and missed 4, where the plain rule called none. Every night it got wrong is listed here. |
| 2:22 | **AWS console.** The Step Functions graph of the `/demo` run, paused at the wait; then EventBridge Scheduler's three schedules; then the Lambda list; then one night's item in DynamoDB with its reasons. | It runs on AWS. EventBridge Scheduler wakes it at 4:30. Lambda decides. Step Functions waits for the farmer's tap. Polly speaks the Hindi. DynamoDB keeps every night and the reasons for it. All of it is one CDK stack, with tests. |
| 2:45 | **Desktop, the first page's limits and the link; end on the GitHub page.** | The farmers shown are simulated, and the test rests on 21 nights. The code, the data and every number are open. Pehra: a night watch for the farmer. |

If the stack is not deployed, the 2:22 row cannot be filmed, and the rules ask for the AWS services to be seen working: deploy first (see "Before recording").

## YouTube description

> Pehra (पहरा) is a night watch that calls farmers before the frost: a Hindi voice note on Telegram before sunset, a page that speaks, one tap to confirm, and a neighbour told if nobody answers. Built on AWS for Winter Hacks 2026 (WeMakeDevs × AWS Builder Center).
>
> 0:00 The night the forecast was 7.8 degrees wrong
> 0:50 The farmer's phone
> 1:26 Reminder, then the neighbour
> 1:42 The helper's register
> 1:52 Does it work? The proof
> 2:22 Where AWS fits
> 2:45 Limits
>
> Simulated in this video: every farmer named (Ramlal ji and the others) is made up; the Telegram run is a practice run of the recorded night of 13 December 2026, with one-minute waits instead of an hour.
>
> Code and data: https://github.com/SaudSatopay/pehra · Live site: https://main.dhz2g5dnq18y0.amplifyapp.com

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
