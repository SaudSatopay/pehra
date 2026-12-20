<p align="center">
  <a href="https://pehra-rust.vercel.app"><img src="docs/img/banner.png" width="100%" alt="Pehra (पहरा), a night watch that calls farmers before the frost. The night of 13 December 2026 at Fatehpur drawn to scale at dawn: the forecast's pale line holds near 8°C while Pehra's stitched estimate falls to the 2°C danger line; the thermometer's reading, 0.1°C, is marked in saffron at 7 AM, and needles of frost have grown on the dark seedlings along the field."></a>
</p>

<h3 align="center">A night watch that calls farmers before the frost.<br>पाला पड़ने से पहले किसान को ख़बर करता है।</h3>

<p align="center">
  <a href="https://main.dhz2g5dnq18y0.amplifyapp.com"><img alt="Live on AWS Amplify" src="https://img.shields.io/badge/live_on_AWS-amplifyapp.com-f2a20c?style=for-the-badge&labelColor=0a0e24"></a>
  <a href="https://pehra-rust.vercel.app"><img alt="Live preview on Vercel" src="https://img.shields.io/badge/live_preview-pehra--rust.vercel.app-f2a20c?style=for-the-badge&labelColor=0a0e24"></a>
  <a href="https://www.wemakedevs.org/aws/winter"><img alt="Built for Winter Hacks 2026, WeMakeDevs × AWS" src="https://img.shields.io/badge/WeMakeDevs_×_AWS-Winter_Hacks_2026-33438a?style=for-the-badge&labelColor=0a0e24"></a>
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-2f8f5b?style=for-the-badge&labelColor=0a0e24"></a>
</p>

<p align="center">
  <img alt="AWS CDK" src="https://img.shields.io/badge/AWS_CDK-TypeScript-b5532e?style=flat-square&labelColor=0a0e24">
  <img alt="AWS Step Functions" src="https://img.shields.io/badge/AWS-Step_Functions-b5532e?style=flat-square&labelColor=0a0e24">
  <img alt="AWS Lambda, Python 3.13" src="https://img.shields.io/badge/AWS_Lambda-Python_3.13-b5532e?style=flat-square&labelColor=0a0e24">
  <img alt="Amazon Polly, Hindi voice Kajal" src="https://img.shields.io/badge/Amazon_Polly-Hindi_·_Kajal-b5532e?style=flat-square&labelColor=0a0e24">
  <img alt="Amazon DynamoDB" src="https://img.shields.io/badge/Amazon-DynamoDB-b5532e?style=flat-square&labelColor=0a0e24">
  <img alt="Telegram" src="https://img.shields.io/badge/Telegram-voice_notes-162259?style=flat-square&labelColor=0a0e24">
  <img alt="React 19 and TypeScript" src="https://img.shields.io/badge/React_19-TypeScript-162259?style=flat-square&labelColor=0a0e24">
  <img alt="GSAP and Lenis" src="https://img.shields.io/badge/motion-GSAP_·_Lenis-162259?style=flat-square&labelColor=0a0e24">
</p>

<p align="center">
  <a href="#what-a-farmer-gets">What a farmer gets</a> &nbsp;|&nbsp;
  <a href="#how-well-it-works">How well it works</a> &nbsp;|&nbsp;
  <a href="#where-aws-fits">Where AWS fits</a> &nbsp;|&nbsp;
  <a href="#how-a-decision-is-made">How a decision is made</a> &nbsp;|&nbsp;
  <a href="#the-look">The look</a> &nbsp;|&nbsp;
  <a href="#run-it-on-your-laptop">Run it</a> &nbsp;|&nbsp;
  <a href="#limits">Limits</a>
</p>

# Pehra (पहरा)

On the night of 13 December 2026 the forecast for Fatehpur, in the Shekhawati region of Rajasthan, said the low would be 7.9 °C. In the morning the thermometer read 0.1 °C. On clear, still winter nights, forecasts for this flat, dry country run several degrees warm, and official frost warnings name a whole state or division, often after the first frost has fallen.

Pehra keeps watch over one field at a time. At 4:30 every evening it reads the forecast, corrects it by what that place's thermometer has done on nights like this one, and asks whether this crop is in danger tonight. If it is, the farmer gets a short Hindi voice note on Telegram before sunset, and a page that shows the night as a picture: one word, one drawing, one big button. One tap says the work is done. If nobody taps within an hour, Pehra reminds them, and an hour after that it tells a neighbour. At 8:30 the next morning it asks what really happened and records it.

Built for [Winter Hacks](https://www.wemakedevs.org/aws/winter) (WeMakeDevs × AWS Builder Center), 17–20 December 2026.

> [!NOTE]
> **Live on AWS: [main.dhz2g5dnq18y0.amplifyapp.com](https://main.dhz2g5dnq18y0.amplifyapp.com).** The site on AWS Amplify, talking to the live API in Mumbai (ap-south-1).
>
> **Preview: [pehra-rust.vercel.app](https://pehra-rust.vercel.app).** A static copy of the site on Vercel for people to look at. It is not the AWS deployment, holds no real farmer's data and sends no messages.
>
> **Status.** Deployed to AWS in Mumbai (ap-south-1) on 20 December 2026 from the CDK stack in [infra/](infra/): the schedules, the seven functions, the NightWatch state machine, the table, the bucket, the API and the Amplify site are running, with eight simulated fields and Polly's Hindi voice. The first practice run through Telegram went end to end at 3:18 PM that day: Polly spoke the warning, the call went unanswered for its minute, the reminder went out, "done" was tapped, and the run closed without telling the neighbour, in 1 minute 37 seconds. The video will be added here when it exists.

<table>
  <tr>
    <td width="60%"><a href="https://pehra-rust.vercel.app"><img src="docs/img/landing.jpg" alt="Pehra's first page, the night film: the headline reads the forecast said 7.9°C, the thermometer read 0.1°C, over the indigo night of 13 December 2026 at Fatehpur, with the forecast and Pehra's estimate drawn on a true temperature scale above a row of young plants."></a></td>
    <td width="40%"><a href="https://pehra-rust.vercel.app/#/night/fatehpur-2026-12-13"><img src="docs/img/night.jpg" alt="The replay of 13 December 2026 at Fatehpur held at dawn: the forecast line stays near 8°C while Pehra's estimate reaches the 2°C danger line, frost stands on the seedlings, the thermometer's 0.1°C is marked, and the verdict reads called, frost came; beside it, the decision and its reasons."></a></td>
  </tr>
  <tr>
    <td align="center"><sub>The first page: one real night, as printed cloth</sub></td>
    <td align="center"><sub>One night replayed, with every reason kept</sub></td>
  </tr>
</table>

## What a farmer gets

<sub lang="hi">किसान को क्या मिलता है</sub>

Pehra is built for farmers who may not read.

![Three phone screens of the practice page: tonight's warning in Hindi, the word पाला (frost) in frost white over the night sky with frosted seedlings below and buttons to listen, water and cover; the same page after the farmer tapped "done", now a note that the watch goes on, sleep; and the same warning in English.](docs/img/farmer-page.jpg)

- **A voice note** in Hindi (Amazon Polly, voice Kajal): how cold it will get and what to do: water the field in the evening, cover the nursery, leave the hoe for tomorrow.
- **A page that speaks**: every word and every button on it plays a recorded Hindi clip when tapped. The verdict is one word (पाला, frost) on a drawing of tonight's sky, made as tie-dyed cloth. There is nothing to type, no menu and no scrolling on a 360 × 740 phone screen.
- **One tap to confirm.** The button turns into a stamp, and the page says aloud that it is done.
- **It still works with no signal.** The last verdict and its voice note are kept on the phone, with the date they came.
- **The morning question**: did frost fall? The answer grades the night on Pehra's own scoreboard, so a wrong call is counted, not forgotten.

Everything a farmer must read reaches a contrast of 7:1, checked against the cloth's colours at every hour of the night. The farmer's page loads 95 kB of JavaScript (gzipped), and its fonts are cut to the letters Pehra uses.

## How well it works

<sub lang="hi">यह कितना सही निकला</sub>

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

<sub lang="hi">AWS कहाँ काम आता है</sub>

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

<sub lang="hi">फ़ैसला कैसे होता है</sub>

![The replay of 13 December 2026 at Fatehpur held at dawn: the forecast line stays near 8°C while Pehra's estimate for the field falls to the 2°C danger line and frost stands on the seedlings; beside it, the decision "Frost tonight, chance 6 in 10" and the numbered reasons.](docs/img/night.jpg)

Plain, tested Python in [engine/](engine/) makes every decision. No language model decides anything.

1. **What kind of night.** Cloud, wind and evening dryness from the forecast give a score for how freely the ground will lose heat.
2. **The local gap.** Each place has a memory: how far its thermometer has fallen below the day-before forecast, on clear calm nights and on other nights. Tonight's forecast is corrected by that gap, scaled by the night's score, with the spread of the gap as its uncertainty.
3. **The crop.** Each crop has its own danger point. The chance that the field falls below it decides between a call, a heads-up and staying quiet.
4. **The reasons are kept.** Every night is stored with the numbers that produced it, and the helper's register shows them.

## The look

<sub lang="hi">रूप-रंग</sub>

The site is drawn from one real night, not from a template: every line, dot and label on it is read from a recorded night's file.

| | What it is | Why |
|---|---|---|
| **The night film** | The first page plays the night of 13 December 2026 at Fatehpur as the reader scrolls, 4 PM to 9 AM: the forecast and Pehra's estimate on a true temperature scale, the 2°C line at the field's edge, the call at 5:30 PM, and the thermometer's 0.1°C marked at dawn with the 7.8°C it fell below the forecast | The story is the data: a reader sees the gap open, the call go out and the frost come, in the order it happened |
| **The sky** | Indigo all night; the hour's colour (madder at dusk, ochre at dawn) only at the horizon; a fine grain like cloth | Quiet enough that the lines and the words read first |
| **Frost** | Needles of ice grown on the seedlings segment by segment, side needles at sixty degrees as frost grows, from the leaf edges that face the sky | White is kept for frost alone: when white appears, it is the frost taking the crop |
| **Colour** | Deep indigo, warm paper-white for words, pale indigo for the forecast; saffron only for the thermometer's reading and the one thing to press | One warm colour, two meanings at most: what really happened, and what to do |
| **The type** | Tiro Devanagari Hindi for headings and figures on the visitors' pages; Anek Devanagari and Anek Latin for text and for everything on a farmer's page | Each family carries both scripts, so Hindi and English sit as equals; a farmer's phone never downloads the heading face |
| **The proof** | Tables in tabular figures, every reported night on one temperature scale beside the 2°C line, the wrong nights listed by name | A data page should look like one: nothing on it is decoration |

Motion is kept for what it explains. The night film follows the reader's scroll ([Lenis](https://github.com/darkroomengineering/lenis) smooths it), the opening headline rises once, line by line, and the drawings of how the watch works draw themselves ([GSAP](https://gsap.com/) with SplitText and DrawSVG). These load only on the site's own pages, never on a farmer's page. When the reader asks for reduced motion, nothing moves: the film is one still picture at dawn with the night's moments listed under it. The farmer's page stays at 99 kB of JavaScript and works on 2G.

## What is where

| Folder | What it holds |
|---|---|
| [`engine/`](engine/) | The decision: plain, tested Python. Calibration, replays and the proof |
| [`backend/`](backend/) | The seven Lambda functions and the scripts that seed, record and connect |
| [`infra/`](infra/) | One AWS CDK stack in TypeScript, with tests of the template |
| [`web/`](web/) | The site and the farmer's page: React 19, TypeScript, Vite, canvas and SVG |
| [`docs/`](docs/) | The proof, the architecture, the design, sources and licences |
| [`scripts/`](scripts/) | `prove.sh`, which runs every check in every part |

## Run it on your laptop

<sub lang="hi">अपने लैपटॉप पर चलाएँ</sub>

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

<sub lang="hi">AWS पर लगाएँ</sub>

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

<sub lang="hi">सीमाएँ</sub>

- **Few thermometers.** The proof rests on 21 nights of 2026 with a dated reading from a news report or a weather office release, at a handful of places. It is a test of the idea, not of a product.
- **The farmers on the site are simulated.** Every farmer named on the site is made up and labelled so. No real farmer has used Pehra yet.
- **The live watch knows more than the test did.** The proof used only readings from before 2026; the live watch uses every reading in hand, 2026 included. On 13 December 2026, today's memory would give Fatehpur a heads-up rather than a call.
- **The danger points and calling bands were set by hand**, before the test, not learned.
- **A wrong cloud forecast makes a wrong call.** Pehra corrects the forecast's temperature, not its sky.
- **Hindi only, and only by Telegram.** Polly has no Marwari, Punjabi or Haryanvi voice. Amazon Connect is not offered to Indian accounts, and SMS from a new account reaches only numbers verified in advance, so there are no phone calls or text messages.
- **Not yet checked by a Hindi speaker** reading every message aloud, or on a cheap Android phone in sunlight.

## More

<sub lang="hi">और पढ़ें</sub>

- [docs/proof.md](docs/proof.md): the test, every night, and what went wrong.
- [docs/architecture.md](docs/architecture.md): the AWS stack in detail.
- [docs/design.md](docs/design.md): the design, written the night before the event, with what changed during the build.
- [docs/sources.md](docs/sources.md): weather data, thermometer readings, fonts and licences.
- [docs/ai-tools.md](docs/ai-tools.md): the AI tools used, and for what.

The two planning documents were written the night before the event opened, which the rules allow. No code existed before 08:00 IST on 17 December 2026; the commit history starts after that.

Code under the [MIT licence](LICENSE). The Anek fonts are under the SIL Open Font License 1.1. Weather data from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).
