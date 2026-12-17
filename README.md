# Pehra (पहरा)

**A night watch that calls farmers before the frost.**

On the night of 13 December 2026 the forecast for Fatehpur, in the Shekhawati region of Rajasthan, said the low would be 7.9 °C. In the morning the thermometer read 0.1 °C. On clear, still winter nights, forecasts for this flat, dry country run several degrees warm, and official frost warnings name a whole state or division, often after the first frost has fallen.

Pehra keeps watch over one field at a time. At 4:30 every evening it reads the forecast, corrects it by what that place's thermometer has done on nights like this one, and asks whether this crop is in danger tonight. If it is, the farmer gets a short Hindi voice note on Telegram before sunset, and a page that shows the night as a picture: one word, one drawing, one big button. One tap says the work is done. If nobody taps within an hour, Pehra reminds them, and an hour after that it tells a neighbour. At 8:30 the next morning it asks what really happened and records it.

Built for [Winter Hacks](https://www.wemakedevs.org/aws/winter) (WeMakeDevs × AWS Builder Center), 17–20 December 2026.

![Pehra's first page: "The forecast said 7.9°C. The thermometer read 0.1°C." beside the night drawn as tie-dyed cloth, with the forecast's thread staying high and Pehra's estimate falling into the field.](docs/img/landing.jpg)

**Status.** Built and tested on a laptop. Not yet deployed to AWS; the live link, a recording of a real Step Functions run and the video will be added here when they exist.

## What a farmer gets

Pehra is built for farmers who may not read.

![Three phone screens in Hindi: tonight's warning, the word पाला (frost) over a drawing of the night sky with buttons to listen, water and cover; the same page after the farmer tapped "done", now a stamp that says the watch goes on, sleep; and the morning question, did frost fall, with two pictured answers.](docs/img/farmer-page.jpg)

- **A voice note** in Hindi (Amazon Polly, voice Kajal): how cold it will get and what to do: water the field in the evening, cover the nursery, leave the hoe for tomorrow.
- **A page that speaks**: every word and every button on it plays a recorded Hindi clip when tapped. The verdict is one word (पाला, frost) on a drawing of tonight's sky, made as tie-dyed cloth. There is nothing to type, no menu and no scrolling on a 360 × 740 phone screen.
- **One tap to confirm.** The button turns into a stamp, and the page says aloud that it is done.
- **It still works with no signal.** The last verdict and its voice note are kept on the phone, with the date they came.
- **The morning question**: did frost fall? The answer grades the night on Pehra's own scoreboard, so a wrong call is counted, not forgotten.

Everything a farmer must read reaches a contrast of 7:1, checked against the cloth's colours at every hour of the night. The farmer's page loads 95 kB of JavaScript (gzipped), and its fonts are cut to the letters Pehra uses.

## How well it works

Pehra was taught each place's habits from readings taken before 1 January 2026, then run on every night of 2026 for which a dated thermometer reading could be found, using the forecast as it stood the day before. The full method, every night and every mistake are in [docs/proof.md](docs/proof.md).

<!-- scoreboard: copied from docs/proof.md by `uv run python -m pehra.calibrate`. Do not edit by hand. -->
**The result.** Frost came on 11 of those nights. Pehra called
10 of them, gave a heads-up on 1, and missed
0. The plain forecast rule called 2. On the
10 nights without frost Pehra raised 1 false
alarm; in its first run it raised 5. Over every night of one
mild winter at two stations, which nobody picked for being cold,
frost came on 9 nights: Pehra called 2, gave a heads-up on 3 and missed 4; the plain forecast rule called 0.

| Outcome | Pehra | First run | Plain forecast rule |
|---|---|---|---|
| Called, frost came | 10 | 10 | 2 |
| Heads-up only, frost came | 1 | 1 | 0 |
| Stayed quiet, frost came | 0 | 0 | 9 |
| Called, no frost | 1 | 5 | 0 |
| Heads-up, no frost | 3 | 1 | 0 |
| Stayed quiet, no frost | 6 | 4 | 10 |
<!-- /scoreboard -->

The second run added a fog rule after the first run had been seen, so its lower count of false alarms is not an independent test; the proof page says so and keeps the first run beside it.

## Where AWS fits

Everything runs on AWS and is deployed from code: one CDK stack in [infra/](infra/).

| Service | What it does in Pehra |
|---|---|
| Amazon EventBridge Scheduler | Starts the evening watch at 4:30 PM, a second try at 5:00 PM for any field still without a forecast, and the morning verdict at 8:30 AM, on India time |
| AWS Lambda (Python 3.13, Powertools for AWS Lambda) | Seven small functions: harvest, decide, speak, send, webhook, api and verdict |
| AWS Step Functions (Standard) | One run per warned field: speak, send, wait for the farmer's tap with a task token, remind after an hour, tell the neighbour after another |
| Amazon DynamoDB | One on-demand table: fields, every night with its reasons, each place's memory, calls and links |
| Amazon S3 | Each evening's forecast exactly as it was fetched, and the voice notes |
| Amazon Polly | The Hindi voice (Kajal, neural), as `ogg_opus` so Telegram plays it as a voice note; also the site's spoken labels |
| Amazon API Gateway (HTTP API) | The site's API and Telegram's webhook |
| AWS Amplify Hosting | The site |
| AWS Secrets Manager | The Telegram token, the webhook secret and the helper's key |
| Amazon CloudWatch and AWS X-Ray | Logs and traces for every function and for the state machine |
| AWS CDK (TypeScript) | All of the above, with tests of the template |

```mermaid
flowchart LR
  subgraph evening["4:30 PM, India time"]
    S1[EventBridge Scheduler] --> H[harvest] --> D[decide]
    H --> S3[(S3: forecast as fetched)]
    D --> DB[(DynamoDB)]
  end
  D -- "frost tonight" --> SF
  subgraph SF["Step Functions: one run per field"]
    SP[speak: Polly] --> SE[send: Telegram] --> W{tap within an hour?}
    W -- no --> R[remind] --> W2{tap?}
    W2 -- no --> N[tell the neighbour]
  end
  T[Telegram] --> AG[API Gateway] --> WH[webhook] -- "task token" --> W
  subgraph morning["8:30 AM"]
    S2[EventBridge Scheduler] --> V[verdict] --> DB
  end
  P[Farmer's phone] --> AM[Amplify Hosting] --> AG2[API Gateway] --> API[api] --> DB
```

More detail, including what each function reads and writes, is in [docs/architecture.md](docs/architecture.md).

## How a decision is made

![The replay of 13 December 2026 at Fatehpur: the forecast's thread stays near 8°C while Pehra's estimate for the field falls below the 2°C danger line; beside it, the decision "Frost tonight, chance 6 in 10" and the numbered reasons.](docs/img/night.jpg)

Plain, tested Python in [engine/](engine/) makes every decision. No language model decides anything.

1. **What kind of night.** Cloud, wind and evening dryness from the forecast give a score for how freely the ground will lose heat.
2. **The local gap.** Each place has a memory: how far its thermometer has fallen below the day-before forecast, on clear calm nights and on other nights. Tonight's forecast is corrected by that gap, scaled by the night's score, with the spread of the gap as its uncertainty.
3. **The crop.** Each crop has its own danger point. The chance that the field falls below it decides between a call, a heads-up and staying quiet.
4. **The reasons are kept.** Every night is stored with the numbers that produced it, and the helper's register shows them.

## Run it on your laptop

You need Node 22 with pnpm 11, and Python 3.13 with [uv](https://docs.astral.sh/uv/).

```bash
bash scripts/prove.sh   # every test, lint and type check in every part, and cdk synth
```

To see the site against a stand-in API with recorded replies:

```bash
cd web
pnpm install
node scripts/fixture-api.mjs        # the stand-in API, on port 8787
pnpm exec vite --mode fixtures      # then open http://localhost:5173
```

Pages worth opening: `#/` (the first page), `#/night/fatehpur-2026-12-13` (one real night, replayed), `#/proof`, `#/register`, and a farmer's page in each state: `#/tonight/call`, `#/tonight/answered`, `#/tonight/heads`, `#/tonight/quiet`, `#/tonight/morning`, `#/tonight/practice`.

To rebuild the proof from the recorded data: `cd engine && uv run python -m pehra.calibrate`.

## Deploy it

You need an AWS account with credentials set up for the AWS CLI, and a Telegram bot made with [@BotFather](https://t.me/BotFather).

```bash
cd infra && pnpm install
pnpm exec cdk bootstrap
pnpm exec cdk deploy -c botName=<your bot's username>
cd ..
uv run --project backend python scripts/seed_fields.py --table <TableName> --bucket <BucketName>
uv run --project backend python scripts/make_audio.py
uv run --project backend python scripts/connect_telegram.py
uv run --project backend python scripts/deploy_web.py
```

`TableName` and `BucketName` are printed by `cdk deploy`. `connect_telegram.py` asks for the bot's token without showing it and stores it only in Secrets Manager. `make_audio.py` records the site's spoken labels with Polly; until it runs, the phone's own voice reads them.

## Limits

- **Few thermometers.** The proof rests on 21 nights of 2026 with a dated reading from a news report or a weather office release, at a handful of places. It is a test of the idea, not of a product.
- **The farmers on the site are simulated.** Every farmer named on the site is made up and labelled so. No real farmer has used Pehra yet.
- **The live watch knows more than the test did.** The proof used only readings from before 2026; the live watch uses every reading in hand, 2026 included. On 13 December 2026, today's memory would give Fatehpur a heads-up rather than a call.
- **The danger points and calling bands were set by hand**, before the test, not learned.
- **A wrong cloud forecast makes a wrong call.** Pehra corrects the forecast's temperature, not its sky.
- **Hindi only, and only by Telegram.** Polly has no Marwari, Punjabi or Haryanvi voice. Amazon Connect is not offered to Indian accounts, and SMS from a new account reaches only numbers verified in advance, so there are no phone calls or text messages.
- **Not yet checked by a Hindi speaker** reading every message aloud, or on a cheap Android phone in sunlight.

## More

- [docs/proof.md](docs/proof.md): the test, every night, and what went wrong.
- [docs/architecture.md](docs/architecture.md): the AWS stack in detail.
- [docs/design.md](docs/design.md): the design, written the night before the event, with what changed during the build.
- [docs/sources.md](docs/sources.md): weather data, thermometer readings, fonts and licences.
- [docs/ai-tools.md](docs/ai-tools.md): the AI tools used, and for what.

The two planning documents were written the night before the event opened, which the rules allow. No code existed before 08:00 IST on 17 December 2026; the commit history starts after that.

Code under the [MIT licence](LICENSE). The Anek fonts are under the SIL Open Font License 1.1. Weather data from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).
