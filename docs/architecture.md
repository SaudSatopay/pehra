# Architecture

Pehra is one AWS CDK stack ([infra/lib/pehra-stack.ts](../infra/lib/pehra-stack.ts)). Seven Python Lambda functions carry data between AWS and the decision engine in [engine/](../engine/); the engine itself has no AWS code and is the same package the proof runs.

## One night

**4:30 PM India time.** EventBridge Scheduler starts `harvest`. It fetches the forecast for every place with an enrolled field from Open-Meteo (each fetch tried three times, with an 8-second limit), stores each reply in S3 exactly as it came (`snapshots/<evening>/<cell>.json`), and hands the night to `decide`. It stops fetching while 30 seconds of its time are left, so `decide` is always called.

`decide` runs the engine for each field: the night's radiative score, the place's learned gap, the crop's danger point, and a verdict of CALL, HEADS_UP, QUIET or STALE. A field with no forecast, or one that cannot be read, is STALE: no advice is given. Every night is written to DynamoDB with the numbers that produced it. For each CALL and HEADS_UP it starts one run of the `NightWatch` state machine. A fault in one field is logged and the others are still decided.

**5:00 PM.** A second schedule runs `harvest` again, before sunset. It fetches only what 4:30 could not, so a kept reply stays the one its decision was made from; a field that was STALE and now has a forecast is decided again. Fields decided at 4:30 are left alone.

**The confirmation run** (Step Functions, Standard, at most four hours):

```
Speak ─▶ warning? ── heads-up ─▶ HeadsUp ─────────────────────────────▶ Close
                 └── call ─▶ Call (wait) ─▶ Answered? ── done ────────▶ Close
                               │ timeout       ▲     └── otherwise ─▶ TellNeighbour ─▶ Close
                               ▼               │
                             Remind (wait) ────┘ timeout ─▶ TellNeighbour
```

- `speak` asks Polly for the Hindi message (voice Kajal, neural, `ogg_opus`) and stores it in S3 under a hash of its words, so the same words are spoken once.
- `send` delivers it on Telegram as a voice note with two buttons, "done" and "I can't", and its link to the farmer's page. The Call and Remind steps wait with a task token for an hour each.
- When the farmer taps, Telegram calls the API's `/telegram` route. `webhook` checks Telegram's secret header, records the answer and returns the task token, which moves the run on. A tap on the farmer's page does the same through `/tonight/{token}/confirm`.
- If neither wait is answered, `send` tells the field's neighbour. If the voice fails, the words are still sent; if anything else fails, the night is still closed.

**8:30 AM.** EventBridge Scheduler starts `verdict`. It asks every warned farmer whether frost fell, and grades each night by the farmer's answer or, failing that, by a thermometer reading. The grades make the live scoreboard. The farmer's page asks the same question from 8 AM; before that the night is still on, and the page keeps the warning.

## Functions

| Function | Started by | Reads | Writes |
|---|---|---|---|
| `harvest` | Scheduler, 4:30 PM and 5:00 PM | fields; Open-Meteo | S3 `snapshots/`; invokes `decide` |
| `decide` | `harvest` | fields, place memories, snapshots | nights; starts `NightWatch` runs |
| `speak` | `NightWatch` | the night | S3 `voice/` (Polly) |
| `send` | `NightWatch` | the night, the voice note | Telegram; the night's progress |
| `webhook` | API Gateway `POST /telegram` | the secret | answers; task tokens; links a chat to a field |
| `api` | API Gateway, the site's routes | fields, nights, scores | answers; new fields |
| `verdict` | Scheduler, 8:30 AM | nights | grades; the morning question |

Each has its own log group, X-Ray tracing, and only the permissions it needs (granted per function in the stack).

## The API

| Route | Who calls it |
|---|---|
| `GET /tonight/{token}` | A farmer's page: tonight's verdict, a fresh link to the voice note, the last seven nights |
| `POST /tonight/{token}/confirm` | The farmer's "done" or "I can't" |
| `POST /tonight/{token}/morning` | The farmer's answer: did frost fall? |
| `POST /fields` | The helper's enrolment of a field (needs the helper's key) |
| `GET /register` | The helper's register, with every reason (needs the helper's key) |
| `GET /register/public` | The same for simulated fields and practice runs only |
| `GET /proof` | The live scoreboard |
| `POST /telegram` | Telegram (checked against the webhook secret) |

A farmer's link is a long random token, not a name or a phone number. The first Telegram chat to open a link with `/start` keeps that field: anyone the page's link is forwarded to can read the page, but cannot move the warnings to their own phone. To move a field to a new phone, the helper enrols it again. Voice notes are private in S3 and reached by links signed for up to 12 hours (no longer than the function's own credentials last), on the bucket's regional address. The API is throttled (burst 50, 20 a second). Only `send`, `webhook`, `api` and `verdict` may read the secret.

## The table

One DynamoDB table, on demand, with a partition key `pk`, a sort key `sk` and one index `gsi1`.

| Item | `pk` | `sk` |
|---|---|---|
| A field | `FIELD#<id>` | `META` |
| A night of a field | `FIELD#<id>` | `NIGHT#<evening>` |
| A place's memory | `PLACE#<id>` | `MEMORY` |
| A farmer's link | `TOKEN#<token>` | `FIELD` |
| A Telegram chat | `CHAT#<chat id>` | `FIELD#<id>` |
| Practice limits | `PRACTICE#<chat id>`, `PRACTICE_DAY` | `LAST`, `<day>` |

`gsi1` lists all fields, all places, and all nights of one evening for the register.

## The site

A static React app on Amplify Hosting. Everything a judge sees first (the landing page, the replays, the proof) is built from data bundled with the site, so it never depends on the live stack. The farmer's page and enrolment talk to the API. A service worker keeps the farmer's page and its fonts on the phone, so the page opens with no network and shows the last verdict it saw.

## Running without AWS

- The backend's tests run every handler against moto (DynamoDB, S3, Step Functions, Polly, Secrets Manager) and a stand-in Telegram.
- The stack's tests check the synthesised template: schedules, waits, permissions, CORS.
- `web/scripts/fixture-api.mjs` stands in for the API with recorded replies, so the site can be seen in every state.

`bash scripts/prove.sh` runs all of these.

## Deployment

See "Deploy it" in the [README](../README.md). The Telegram token is never in the code or the template: `scripts/connect_telegram.py` puts it in Secrets Manager.
