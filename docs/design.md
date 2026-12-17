# Pehra (पहरा): the night watch that calls before the frost

Design document for the Winter Hacks entry (WeMakeDevs x AWS, 17–20 December 2026).

> Written shortly after midnight IST on 17 December 2026, before the hackathon clock opened at 08:00 IST. It is planning only. No product code, repository, scaffold or asset existed when this was written. Numbers marked *(night-before check)* come from throwaway queries against public weather archives and must be re-derived by the project's own code after the start.

## What the build changed

The text below is kept as it was written. Where the build departed from it, the change is listed here; the numbers that count are in [proof.md](proof.md), which the code writes.

- **Calm wind (6.2)** is below 10 km/h on the forecast's 10 m wind, not 7. FAO's 2 m/s is measured at 2 m, which is about 10 km/h at 10 m. Decided before any test was run.
- **The gap (6.2, 6.3).** Each place learns two gaps, one for clear calm nights and one for other nights, instead of a fixed 0.5 °C on other nights: records at Churu and Hisar show the forecast running warm on cloudy nights too. The gap is scaled by the night's score instead of switched on and off. There is no separate forecast-error term (6.2, step 4), because the gap is itself measured against day-before forecasts.
- **A fog rule (6.2)** was added after the first full test raised five false alarms: a very humid evening forecast shrinks the clear-night gap. It was written after seeing those nights, so the proof keeps the first run beside the second and says the lower count is not an independent test.
- **Heads-ups are scored on their own**, never counted as hits.
- **Ensembles (6.1)** are not fetched. The spread comes from each place's memory.
- **The live watch's memory** uses every reading in hand, 2026 included; the proof's uses only readings from before 2026. The README says so.
- **Replay nights (5.2).** The Jalandhar 12–13 January 2026 "miss" has no dated thermometer reading, so it cannot be scored. The replay shows eight nights instead, including two verified wrong ones (a false alarm at Fatehpur on 15–16 December 2026, and a heads-up at Sikar on 10–11 January 2026 when frost came) and the foggy night the first run got wrong. The mild night is 12 December 2026. So the honesty line "a wrong cloud forecast produces a miss; one is in the replay" (10) became: the replay shows the wrong nights the test found.
- **No map (5.4).** Enrolment takes the phone's location, or a spoken list of the places Pehra knows.
- **Not used (8):** Amazon Location Service and Bedrock. Messages are fixed text in both languages.
- **The farmer's verdict (5.3)** is always drawn on the night sky; only the morning question gets the dawn, because the saffron word lost contrast against the dusk colours.
- **Added during the build (5.8):** every control on a farmer's screen speaks, including the language switch and the village names; the last verdict and its voice note are kept on the phone for when there is no network; and everything a farmer must read is held to 7:1 contrast against the cloth at every hour.
- **After the code review (17 December 2026):** a place with fewer than three measured clear, calm nights still counts as learning, held at a spread of at least 2 °C (it changed no decision in the proof); a forecast missing more than one hour between 2 and 7 AM is STALE; the farmer's page asks the morning question from 8 AM, not from midnight; a second evening try at 5:00 PM; the first Telegram chat to open a link keeps its field; a heads-up gives the field's own advice; the proof's headline gives the every-night test beside the reported nights.
- **Not done yet:** section 11 (calls to growers, the Hindi read-through, real fields) and deployment.

## 1. What it is, and why

A vegetable grower near Fatehpur in Sikar district, Rajasthan, at 5:30 on a clear December evening. The weather forecast for tonight says a low of about 8°C. By dawn the thermometer at Fatehpur reads 0°C and there is ice on the crop.

Pehra is a night watch for that farmer. Each evening it checks the forecast for one field, corrects it for how that place actually behaves on clear nights, and decides whether the crop is in danger. If it is, the farmer gets a short Hindi voice message before sunset saying how cold it will get and what to do. One tap confirms. If nobody taps, a neighbour is told. In the morning Pehra checks what happened and remembers it.

"Pehra" means a watch or guard duty in Hindi, the thing a night watchman keeps so that everyone else can sleep.

### Why it is needed

| Finding | Source |
|---|---|
| On the night of 13–14 Dec 2026 the day-before forecast minimum for the Fatehpur grid cell was 7.9°C. Fatehpur recorded 0.1°C on 14 Dec. | Open-Meteo Previous Runs API *(night-before check)*; [PTI via ThePrint](https://theprint.in/india/cold-wave-frost-warning-in-parts-of-rajasthan-as-mercury-dips-to-0-1-degrees-celsius/3125971/) |
| The same gap of 6–8°C appears at Fatehpur on clear nights in Jan 2023 and Dec 2024. | Open-Meteo archive *(night-before check)*; [Tribune](https://www.tribuneindia.com/news/india/severe-cold-wave-engulfs-parts-of-rajasthan-fatehpur-records-minus-1-3c/amp) |
| Dec 2024: over 1,000 ha of open-field vegetables spoiled in Sikar district. | [Aaj Tak](https://www.aajtak.in/india/news/story/rajasthan-weather-forecast-cold-wave-in-fatehpur-night-temperature-falls-to-zero-degree-celsius-imd-weather-mausam-updates-ralbsa-dskc-2122726-2024-12-17) |
| Jan 2023: frost hit mustard on 87,000 of 95,000 ha in Mahendragarh; potato losses of 30–40% in Punjab, up to 80% in late plantings. | [Tribune](https://www.tribuneindia.com/news/haryana/frost-damages-90-mustard-in-mahendragarh-471990/amp); [Down To Earth](https://www.downtoearth.org.in/climate-change/frost-causes-heavy-damage-to-potato-vegetable-crops-in-north-india-87256) |
| Official frost warnings are worded per state or sub-division ("isolated places"). In Jan 2023 and Jan 2026 the words "ground frost" first appeared on or after the first frost morning. | IMD press releases [15 Jan 2023](https://internal.imd.gov.in/press_release/20230115_pr_2108.pdf), [12 Jan 2026](https://internal.imd.gov.in/press_release/20260112_pr_4642.pdf) |
| All 199 district agro-weather units were discontinued from 1 Mar 2024. | [Down To Earth](https://www.downtoearth.org.in/agriculture/come-march-and-199-district-agromet-units-will-wind-up-as-per-centre-s-order-94175) |
| The Punjab agro-advisory of 15 Dec 2026 runs about 2,900 words over 8 pages and says nothing about frost for potato. | [IMD Chandigarh](https://mausam.imd.gov.in/chandigarh/mcdata/agromet_pun.pdf) |
| The government's own review of its public SMS warnings lists district-level targeting, a 160-character limit, no feedback loop, and a need for farmer-specific warnings. | [GSMA report on SACHET](https://www.gsma.com/solutions-and-impact/connectivity-for-good/mobile-for-development/wp-content/uploads/2025/05/Indias-SACHET-Public-Warning-System.pdf) |
| Voice advisories change what farmers do; a randomised trial in Odisha found 10% lower incidence of severe crop loss. | [PxD](https://precisiondev.org/wp-content/uploads/2025/02/Odisha_RCT_02052025.pdf); [J-PAL on Avaaj Otalo](https://www.povertyactionlab.org/evaluation/mobile-phone-based-extension-services-and-agricultural-advice-cotton-farmers-gujarat) |

What we may claim: no frost-triggered, field-specific voice alert for these growers was found. What we may not claim: that farmers get no warning at all. Cold-wave warnings do come two to four days ahead.

## 2. Goals, non-goals, anti-goals

**Goals**

1. A stranger opens the link on a phone and, within ten seconds and without signing in, sees and hears a real frost night replayed.
2. A farmer who cannot read can understand tonight's verdict and confirm it: voice, a picture, one word, one button.
3. Plain, tested code makes every decision and shows its reasons. A language model, if present at all, only rewords.
4. The proof is honest: archived day-before forecasts against dated station readings, with misses shown.
5. The backend is AWS-native, event-driven and deployed from code, and it works when Bedrock and CloudFront are blocked.
6. It looks hand-made and of its place.

**Non-goals:** our own weather model; pest, disease or market advice; a chat assistant; phone calls or SMS (see section 8); any language other than Hindi for voice; farmer accounts or passwords.

**Anti-goals** (failure even if it works): a generic dashboard look; a wall of text; accuracy claims we have not measured; a model deciding whether to alert; silent fallbacks; simulated data shown as live.

### Scope and priority

Assumed, because the team has not said otherwise: one builder working with an AI coding assistant, no illustrator, and a Hindi speaker available for one read-through. Working deadline: Sunday 20 December, 18:00 IST. The five judging criteria are idea and impact, built on AWS, design and usability, execution, and the demo video; their weights are not published.

The organisers' own advice is that one feature that runs beats five that almost do. So the order is:

1. **Core, never cut:** the replay of real nights; the farmer's Tonight page; the Hindi voice note; the confirm, remind and relay loop on AWS; the engine's tests; the limits section.
2. **Next:** the helper's register with "why"; the proof page; enrolment.
3. **Cut first if late:** the map, model rewording, enrolment polish, the morning question.

## 3. Who uses it

| Person | Device | What they need |
|---|---|---|
| **Kisan** (the farmer) | Cheap Android phone, Hindi, may not read | Tonight's verdict by voice and picture; one tap to confirm |
| **Saathi** (the helper: a literate neighbour, farmer-group worker or extension staff) | Phone | Enrol farmers; see who has not confirmed tonight; see why each decision was made |
| **Visitor** (a judge) | Phone or laptop, English | Understand it in ten seconds; watch a real night; check the method and the AWS build |

## 4. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| A. Send an SMS when the raw forecast drops below a threshold | Simplest. Fails on the evidence: the raw forecast said 7.9°C on a night that reached 0.1°C | Rejected |
| B. A temperature sensor in each field with an alarm | Most accurate. Needs hardware, money and time we do not have, and excludes the smallest farmers | Rejected |
| C. Forecast, plus a learned local gap, plus a crop-aware decision, plus a voice message with confirmation | Needs calibration data and careful honesty about uncertainty. Works with no hardware | **Chosen** |
| D. A language-model agent that reads bulletins and advises | Fashionable. Unverifiable, and past judges marked down thin wrappers around a model call | Rejected |

The user chose the frost-call idea ("B" in our shortlist) and handed the how to me. Choosing C, the region and the art direction below are my calls.

## 5. The experience

Phone-first. Every screen is designed at 360 x 740 first.

### 5.1 Landing (public, English by default, Hindi toggle)

Full-screen night cloth. Headline: **"The forecast said 7.9°C. The field hit 0.1°C."** One sentence beneath: "Pehra is a night watch that calls farmers before the frost." One button: **Watch a real night**.

Below the fold: how it works in three pictures; the scoreboard; what each AWS service does; what Pehra is not.

### 5.2 One night (the replay)

The visitor picks a night from a short strip. Each chip carries a label.

| Night | Place | Label | Why it is here |
|---|---|---|---|
| 13–14 Dec 2026 | Fatehpur, Sikar | RECORDED, day-before forecast | This week. The headline case |
| 14–15 Dec 2024 | Fatehpur and Sikar | RECORDED, day-before forecast | The week vegetables were lost |
| 11–12 Jan 2026 | Bathinda, Punjab | RECORDED, day-before forecast | Potato country; official frost wording came after the frost morning |
| 16–17 Jan 2023 | Jalandhar, Punjab | HINDSIGHT | The documented potato losses; no day-before archive exists for this date |
| 12–13 Jan 2026 | Jalandhar, Punjab | RECORDED, **a miss** | The forecast said cloudy and 4.2°C; it cleared and fell to 1.8°C. We show our failure |
| A mild night | Fatehpur | RECORDED | Pehra stays silent |

A timeline runs from 4 PM to 8 AM. Scrubbing it changes the sky and draws three things: what the forecast said, Pehra's estimate for the field with its uncertainty band, and the station reading at dawn. At 5:30 PM the lantern lights and the actual voice message plays with captions. At dawn a stamp shows the outcome.

The replay runs entirely from data bundled with the site, so it never depends on a live service.

### 5.3 Tonight (the farmer's page, opened by a personal link)

One screen, no menu, no scrolling needed for anything that matters.

```
┌──────────────────────────────┐
│ रामलाल जी · सब्ज़ी            │  name and crop picture
│                              │
│        [ night cloth ]       │  the sky for tonight;
│      lantern lit, saffron    │  frost dots reaching the field
│                              │
│      आज रात  पाला            │  one word, huge
│         0° से 2°             │  expected low, with a thermometer
│                              │
│        ( loudspeaker )       │  plays the voice message
│                              │
│  [पानी picture] [ढकना picture]│  what to do, each speaks on tap
│                              │
│  ┌────────────────────────┐  │
│  │      ✓  कर दिया        │  │  one giant button
│  └────────────────────────┘  │
│        नहीं कर पाऊँगा        │  small second choice
└──────────────────────────────┘
```

- On a safe night the cloth is calm, the lantern is dim, and the word is **चैन** ("rest easy"). No button is needed.
- After confirming: "पहरा जारी है। सो जाइए।" ("The watch continues. Sleep.")
- Next morning the page asks one question with two pictures, a frosted leaf and a green leaf: "सुबह खेत में पाला था?" The answer feeds the scoreboard.
- A strip of seven dots shows the past week: a white dot for a frost call, a hollow dot for a quiet night.

### 5.4 Enrol a field (four spoken steps)

1. **Where.** A button, "खेत यहीं है", takes the phone's location. Or pick the village on a map.
2. **What.** Four pictures: vegetables, mustard, potato, nursery.
3. **When sown.** Festival anchors instead of a calendar: before Dussehra (20 October 2026), between Dussehra and Diwali, after Diwali (8 November 2026). Each is a picture: the Ravana effigy, both, a row of lamps.
4. **Who.** The farmer's name, the neighbour to tell, and a QR code that opens the Telegram bot.

The result is a personal link and a QR card. No password.

Linking rules. A Telegram bot cannot message anyone who has not opened it first.

- The farmer scans the QR code once. That ties their Telegram chat to the field.
- The neighbour has a second QR code on the same card and must scan it once too.
- A farmer who never links Telegram still has the Tonight page. A call still runs; it is delivered to the page only, and the helper's register shows "not linked" so the helper can phone them.
- A neighbour who never linked cannot be told. The register shows the unanswered call to the helper instead.

Enrolment needs the helper's key, which is a private link. It is not open to the public.

### 5.5 The register (the helper's view)

Tonight's fields in four groups: called and confirmed, called with no reply, heads-up, quiet. Each row opens "क्यों?" ("why?"): the inputs, the estimate, the threshold and the rule that fired. A season scoreboard sits at the top.

The real register needs the helper's key. A public, read-only copy shows only the seed fields (see 5.8), so a visitor can look without seeing anyone's details.

### 5.6 Telegram

The bot sends the voice note, one line of text, two buttons (कर दिया, नहीं कर पाऊँगा) and the link to the Tonight page. If there is no tap after 60 minutes it reminds once. After another 60 minutes it tells the neighbour. At 8 AM it asks whether frost fell.

A trial of key-press confirmation in Hindi got 8 responses from 87 farmers ([IDinsight](https://www.idinsight.org/article/ivr-and-text-message-interventions-to-provide-fertilizer-information-to-farmers-experiments-from-india/)). So no reply is treated as normal, the neighbour relay does the real work, and the scoreboard reports sent, opened and confirmed separately.

### 5.7 Seeing a call when the weather is mild

The forecast for the event shows no frost at most places, so the live watch will mostly say "quiet". Three things make the system visible anyway, and each is labelled for what it is.

- **Seed fields.** About eight fields at the real coordinates of the replay places, with invented farmer names, marked SIMULATED. The live watch runs on them every evening from the first deploy. Their messages go to the team's own Telegram chats. Any real enrolled field is marked LIVE.
- **A recorded night through the real pipeline.** The stored forecast for a recorded night is fed to the same deployed functions, state machine, voice and bot, with the clock set to that evening and the 60-minute waits shortened to 60 seconds. Every message and screen from such a run carries "RECORDED · 13 Dec 2026" and the word अभ्यास (practice). This is what the video shows when it shows AWS.
- **Try it yourself.** A visitor opens the bot from the landing page and sends `/demo`. They receive the recorded Fatehpur night as a voice note in their own chat, can tap the button, and can watch the practice register update. Limits: one practice run per chat every 10 minutes, and a daily cap overall.

Practice runs never touch real fields, never count in the scoreboard, and cannot be started for someone else's chat.

### 5.8 Rules for users who cannot read

The evidence, then the rules that follow from it.

| Finding | Source |
|---|---|
| With a text interface, 0 of 20 low-literate users finished the task. With pictures and a recorded voice, 20 of 20 did | [Medhi et al., Microsoft Research India](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ToCHI2711_Medhi.pdf) |
| Of 90 users, 56 could not use nested menus, 48 did not grasp scrolling, and 45 failed with buttons whose function changes | same |
| Digits can be read and typed; letters cannot. Many could not read a four-digit number | same; [MicroSave](https://www.microsave.net/wp-content/uploads/2017/05/Mobile_Wallet_Design_for_Oral_Users.pdf) |
| Hand-drawn pictures work better than photographs or abstract icons. Colour codes and icon conventions from literate culture confuse. No time limits. Offer a practice mode | Medhi; MicroSave |
| Confirm every action; an error must say what to do next | [CGAP](https://cgap.org/node/2817) |
| Pressing a button beats speaking a reply; after a recognition error people blame themselves and stop | [Stanford HCI](https://hci.stanford.edu/publications/paper.php?id=144); [Google](https://blog.google/technology/next-billion-users/voice-users-playbook/) |
| Farmers acted more on a fellow farmer's voice than a scientist's. Male or female voice made no difference | [Stanford HCI](https://hci.stanford.edu/publications/paper.php?id=195); [PxD](https://precisiondev.org/?p=1420) |

Rules for every farmer screen (Tonight, the morning question, the farmer steps of Enrol):

- **It speaks.** Voice first, text second. Every label has a clip that plays on tap.
- **No scrolling.** Everything fits one screen at 360 x 740.
- **Flat.** No menus, no tabs, no back stack. One decision per screen.
- **A button never changes its job.** After a tap, the button is replaced by a still stamp, not by another button.
- **Numbers of one or two digits only**, shown as Western digits, which is what phones and currency use.
- **Drawn pictures of real things.** The listen button is a drawn village loudspeaker, not just a triangle. "Done" is a drawn hand on a tap handle or cover, not just a tick. A familiar symbol may sit beside the drawing, never alone.
- **No typing.** Location, pictures and a number pad.
- **No time limits.** Nothing disappears or expires while the farmer is looking at it.
- **Every action is confirmed** by a spoken line and a visible change. An error says what to do next, aloud.
- **Tap, never speak.** No voice input.
- Touch targets at least 56 px; the main button at the bottom, within thumb reach.
- Meaning never rests on colour alone: colour, shape, word and sound agree.
- Contrast of at least 7:1 for anything essential, so it reads in sunlight.
- The last verdict and its audio work offline.

One thing the research could not answer: whether a synthetic voice works as well as a human one for these users. Nothing was found either way. The call message needs a name and a number, so it is synthesised. If a Hindi speaker on the team can record the fixed lines (the greeting, the three actions, the thanks), use the human recordings for those and say so.

## 6. The decision engine

Pure code, no model. Every number below is an initial, hand-set value to be tuned against the calibration set and published.

### 6.1 Inputs, fetched at 4:30 PM IST and stored unchanged

- Hourly forecast for the grid cell from 6 PM to 9 AM: air temperature at 2 m, dew point, cloud cover, wind, humidity, surface temperature. Three models (ECMWF, GFS, ICON) and their ensembles, about 120 members, for spread.
- The field: crop, sowing window, whether it is low-lying.
- The place's memory: how far below the forecast this place falls on clear nights.

### 6.2 Steps

1. **Freshness gate.** If the forecast is missing or more than 12 hours old, the state is STALE. No advice is given and the helper sees "no data". Pehra never guesses.
2. **What kind of night.** A radiative-night score from cloud (clear is below 20%), wind (calm is below about 7 km/h, the 2 m/s used by [FAO](https://www.fao.org/4/y7223e/y7223e0b.htm)) and evening dryness.
3. **Field minimum.** Three terms, kept apart so nothing is counted twice:
   - The **forecast minimum** is the lowest 2 m air temperature of the night from Open-Meteo's default ("best match") model. Replays use the run made a day earlier; the live watch uses the latest run at 4:30 PM.
   - The **gap** is how far the local thermometer falls below that forecast on clear, calm nights: forecast minimum minus station minimum, both at screen height. It is the model's local error, nothing else. Fatehpur's is about 8°C; Churu's on the one night checked was 0.5°C.
   - The **field minimum** is forecast minimum minus gap. It is still an air temperature at screen height. The extra cooling at leaf level, about 3°C, is already inside the crop thresholds in step 5 and is not subtracted again.

   A field uses the memory of the nearest calibrated place within 40 km. Beyond that it is a new place. A new place gets a prior: the mean and spread of the gap across all calibrated places, computed by the code, with the spread never below 2°C. A new place is marked "learning" and can raise a HEADS-UP at most, unless the uncorrected forecast is itself within 2°C of the crop's threshold. Low-lying fields add one degree to the gap. On nights that are not clear and calm the gap is taken as 0.5°C.
4. **Uncertainty.** A distribution, not a number. Its spread combines the spread of the place's gap with the typical error of a day-before forecast, measured on the recorded nights. Live nights also use the spread of the forecast ensemble when that is larger. Ensembles are not archived for past dates, so replays do not use them.
5. **Crop threshold.** The field-level air temperature at or below which damage is likely.

   | Crop and stage | Threshold | Basis |
   |---|---|---|
   | Vegetables in the open; any nursery | 2°C | Canopy runs about 3°C below screen level; tender tissue is injured from −1°C |
   | Potato with green foliage | 2°C | Foliage injured at −1 to −3°C ([FAO table 4.5](https://www.fao.org/4/y7223e/y7223e0a.htm)) |
   | Mustard, flowering to pod fill | 1°C | −2 to −3°C at flowering (FAO); Hisar trial losses at −2 to −3.5°C |
   | Mustard, vegetative | −1°C | −4 to −6°C early (FAO) |
   | Potato after the foliage is cut; crops near harvest | none | Nothing left to protect, so no call |

   Stage comes from the sowing answer. All of these are hand-set starting values.

   | Sowing answer | Taken as sown on |
   |---|---|
   | Before Dussehra | 10 October |
   | Between Dussehra and Diwali | 30 October |
   | After Diwali | 18 November |
   | Not known | The most frost-sensitive stage is assumed |

   Mustard is vegetative until day 45, flowering to pod fill from day 45 to day 120, and near harvest after that. Potato has green foliage until day 100. Vegetables and nurseries are at risk all winter.
6. **Probability** that the field falls to the threshold.
7. **Decision.**
   - 50% or more: **CALL** (voice note, confirmation, neighbour relay).
   - 20% to 50%: **HEADS-UP** (one line of text, no reminders).
   - Below 20%: **QUIET** (no message; the page says चैन).

   A light irrigation costs roughly ₹350–650 an acre against a possible loss of ₹17,000 or more, so on cost alone a call would pay at under 10%. We set the bar higher on purpose, because a watchman who shouts every night stops being heard. The thresholds are published.
8. **Advice**, from a fixed table keyed by crop, stage and what was done yesterday. Only three actions are ever sent:
   - light watering in the evening (IMD's own wording; FAO puts the gain at up to 3–4°C, best on the first night);
   - cover the nursery or young plants, and uncover by day;
   - do not hoe during a frost spell.

   Never sent: smoke (FAO: "smoke does not help and it does pollute") and sprays of acid or thiourea (hazardous, and no evidence for use the night before). For seed potato where irrigation is being withheld, the wording becomes conditional on the crop still being green.
9. **Trace.** Inputs, intermediate numbers, rule identifiers and a one-line reason in Hindi and English are stored with every decision.
10. **Morning verdict** at 8:30 AM: hit, miss, false alarm or correct quiet. The truth is the farmer's answer, or a station reading where one exists. With neither, the outcome is "unknown" and is not counted. Pehra never grades itself against its own estimate.
11. **Memory.** A new dated station reading updates the place's gap. Farmer answers are recorded and shown; using them to update the gap is out of scope for the event and will be said so.

### 6.3 Calibration and proof

The calibration set is the dated station minimums in section 13, about 25 to 30 nights across ten places.

**Measured after the start** (see [proof.md](proof.md), which is generated by the code): on four verified nights in December 2024 the day-before forecast at Fatehpur ran 7.8, 8.5, 8.3 and 4.2°C above the thermometer, a mean gap of 7.2°C. Applied to the forecast for 13–14 December 2026 (7.9°C) that gives 0.7°C. The station read 0.1°C. That is the central proof: **calibrated on 2024, tested on this week**.

Two things the data corrected in this design. First, the gap is not only a clear-night effect: daily records at Churu and Hisar show the forecast running 2.3 and 1.5°C warm even on cloudy or windy nights, so each place learns two gaps and the fixed 0.5°C was dropped. Second, the gap's spread already contains the forecast's own error, because it is measured against day-before forecasts, so no separate forecast-error term is added.

It is one place and a handful of nights, and it is presented as exactly that. Other places behave differently: Churu's clear-night gap is 2.8°C over 47 nights. That difference between places is why the memory is per place.

**The scoreboard has three parts, never mixed.**

| Part | What it counts | Truth used | What it can show |
|---|---|---|---|
| Reported frost nights | The verified 2026 nights in `engine/data/stations.csv` | News and IMD station readings | Mostly hits and misses. These are nights cold enough to make the news |
| Every night of one winter | Each night from December 2024 to February 2025 at Churu and Hisar | Daily station minimums from NOAA's Global Summary of the Day | Hits, misses, false alarms and correct quiets |
| Live | Nights watched since the first deploy | Farmer answers | Probably a handful of quiet nights. Shown as it is |

*(Night-before check)* NOAA's archive holds daily minimums for Churu (station 42170) and Hisar (42131) up to August 2025 and nothing for 2026. Winter 2024–25 was mild, with Churu's coldest January night at 3.4°C, so the every-night test will mostly measure whether Pehra stays quiet when it should. That is worth showing, and the page will say that it is one mild winter at two stations.

## 7. Words

Templates with slots, in Hindi. Numbers are spoken as Hindi numerals. Speech is slightly slowed, with pauses.

> नमस्कार {name} जी। पहरा की तरफ़ से। आज रात आपके खेत पर पाला पड़ने का डर है। पारा करीब {low} डिग्री तक गिर सकता है। शाम को ही हल्की सिंचाई कर दीजिए, और नर्सरी को टाट, पॉलीथिन या भूसे से ढक दीजिए। कर लें तो नीचे का बटन दबा दीजिए।

Other templates: repeat night (shorter), heads-up (text), neighbour relay, morning question, confirmation thanks.

Vocabulary, taken from Rajasthan agriculture department advisories ([Patrika, Jhalawar](https://www.patrika.com/jhalawar-news/farmers-should-protect-their-crops-from-frost-agriculture-department-issued-advisory-19314380)):

| Meaning | Word |
|---|---|
| Frost; frost falls | पाला; पाला पड़ना |
| Light irrigation | हल्की सिंचाई |
| Nursery | नर्सरी or पौधशाला |
| To cover; with sacking, polythene, straw | ढकना; टाट, पॉलीथिन, भूसा |
| Cold wave | शीतलहर |

Never use कोहरा for frost. It means fog. For the Punjab nights the published Punjabi word for frost is ਕੋਰਾ (kora), which sounds close to it.

Every label in the app also has a pre-made audio clip, generated at deploy time and cached on the phone.

If Bedrock is available, a model may reword a message. Its output is used only if every number in it matches the facts; otherwise the template is sent. The screen says which was used. If Bedrock is not available, nothing changes for the farmer.

All Hindi wording needs a read-through by a native speaker from the region before submission.

## 8. Architecture

```
EventBridge Scheduler ── 4:30 PM IST ──▶ harvest ─▶ S3 (forecast snapshot, unchanged)
                                            │
                                            ▼
                                         decide ─▶ DynamoDB (night record + trace)
                                            │ CALL
                                            ▼
                          Step Functions "NightWatch", one run per called field
                          speak (Polly ─▶ S3) ─▶ send (Telegram) ─▶ wait for tap ──┐
                               ▲                    60 min, then remind            │
                               │                    60 min, then tell neighbour    │
Telegram ─▶ API Gateway ─▶ webhook ─▶ resumes the waiting run ◀────────────────────┘

EventBridge Scheduler ── 8:30 AM IST ──▶ verdict ─▶ DynamoDB (outcome, scoreboard)

Phone ─▶ Amplify Hosting (web app) ─▶ API Gateway ─▶ api ─▶ DynamoDB / S3
```

| Service | Job |
|---|---|
| EventBridge Scheduler | The evening watch and the morning verdict, on India time |
| Lambda (Python, with Powertools for AWS Lambda) | harvest, decide, speak, send, webhook, api, verdict |
| Step Functions (Standard) | The confirmation loop: wait for a tap, remind, tell the neighbour |
| DynamoDB (one table, on demand) | Fields, nights with traces, place memory, calls, links |
| S3 | Forecast snapshots as fetched; voice clips |
| Polly | Hindi voice (Kajal, neural), as `ogg_opus` so Telegram plays it as a voice note |
| API Gateway (HTTP API) | The web app's API and the Telegram webhook |
| Amplify Hosting | The web app |
| Amazon Location Service | Map and village search |
| Secrets Manager | The Telegram token |
| CloudWatch and X-Ray | Logs, metrics, traces |
| Bedrock (Nova Lite) | Optional rewording, behind a switch, labelled |
| AWS CDK | Everything above, deployed from code, one stack |

AWS open-source projects in use: AWS CDK and Powertools for AWS Lambda.

**Constraints found in research, and the answer to each**

| Constraint | Answer |
|---|---|
| Amazon Connect is not available to Indian accounts; the voice sandbox cannot dial India | Telegram voice notes. No phone calls |
| SMS from a new account reaches only numbers we verify ourselves | SMS is left out |
| Polly has Hindi but no Punjabi, Marwari or Haryanvi | Hindi voice only; stated as a limit |
| New accounts have had CloudFront and Bedrock blocked for days | Test both in the first hour. Amplify first; if blocked, serve the site through API Gateway. Bedrock is optional |
| The newer AWS sign-up fixes an Indian account's region to Sydney | Region is a setting, not hard-coded |
| Transcribe needs a paid plan on the newer sign-up | Confirmation is a button, not a spoken reply |
| New accounts have reduced Lambda concurrency | One run per field in Step Functions, with small batches |

**Local mode.** One command runs the whole thing on a laptop against recorded forecasts and stubbed AWS, so the build and the video never depend on an account hold being lifted.

Weather data is from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, free for non-commercial use, no key).

## 9. Art direction

**The idea: रात एक ओढ़नी है, "the night is a veil."** Sikar, Churu and Jhunjhunu are a home of bandhani, the tie-dye cloth made by knotting thousands of tiny points before dyeing so that each knot stays pale. The app's night sky is that cloth.

- **The cloth.** A dyed ground with a faint weave and uneven dye. Its colour follows the hour: rose-terracotta at dusk, indigo, near-black blue at 3 AM, ash-blue with a line of saffron at dawn.
- **The dots.** Small, slightly square resist dots with a darker heart, a little irregular, set in traditional lattices and borders. They are the stars, and they are the frost. As the night cools, dots bloom row by row down toward the field. On a frost night the field band fills with white.
- **The thread.** The temperature line is a running stitch, slightly uneven. White for Pehra's estimate, grey-blue for the forecast, a saffron knot for the station reading.
- **The lantern.** The watchman's hurricane lantern is the mark of the product. It glows saffron when a call is active.
- **The pictures.** Icons drawn as white chalk line work, after the mandana drawings village women make on red-ochre walls: water running in a furrow, a covered nursery bed, a moon, a thermometer, a neighbour.
- **Waves.** Leheriya, the diagonal wave-dyed cloth, for wind and cold-wave strips.

**Colours**, named for what they are:

| Name | Use | Approximate value |
|---|---|---|
| काजल Kajal | deepest night | `#0A0E24` |
| नील Neel | indigo ground | `#162259` |
| गेरू Geru | dusk, earth | `#B5532E` |
| केसर Kesar | the lantern, the alert | `#F2A20C` |
| सरसों Sarson | accent, mustard bloom | `#E8C52A` |
| खड़िया Khadiya | chalk white: frost, text | `#F6F1E4` |
| तोता Tota | confirmed, safe | `#2F8F5B` |
| मजीठ Majith | a miss; used rarely | `#A3262A` |

**Type.** Anek Devanagari and Anek Latin ([Ek Type](https://github.com/EkType/Anek), open licence), one family drawn for Indian scripts, variable in weight and width, so one-word verdicts can be wide and heavy and small labels stay clear. Self-hosted and subset to the characters used. The fallback is the phone's own Noto Devanagari, which costs no download. If Anek looks poor at small sizes on a real cheap phone, small text drops to the system face or to Mukta; no legibility tests were found for any of these, so the phone decides.

**Motion.** The thread stitches itself in; dots bloom in a stagger; the lantern breathes; the sky follows the scrubber. Interface transitions take 200–400 ms. Everything collapses to instant states when the phone asks for reduced motion.

**Sound.** Two taps of a watchman's stick and a short whistle before the voice. Only ever on a tap.

**Not allowed:** purple gradients, glass cards, emoji as icons, stock photographs, a hero with a mock dashboard, default system-looking fonts, a stock icon set.

Motif details are from general knowledge of the craft and should be checked against reference images when building. The Punjab chapter of the replay may later get its own cloth, phulkari; that is a stretch, not a requirement.

## 10. Honesty

Shown in the app, the README and the video description:

- Pehra reads forecasts. It has no sensor in any field.
- The field estimate is a range. We do not forecast leaf temperature.
- Each place's memory rests on a few dated readings taken from news and IMD releases. Fatehpur has two thermometers, an IMD observatory and a research farm, and reports do not always say which.
- A wrong cloud forecast produces a miss. One is in the replay.
- Watering buys a few degrees. It is not a guarantee.
- Thresholds are set by hand.
- Voice is Hindi only. Delivery is Telegram only.
- The 2023 night is hindsight; no day-before forecast is archived for it.
- Any farmer shown who is not a real enrolled person is marked SIMULATED.
- Not affiliated with IMD or any government body.

Four labels appear wherever data is shown: LIVE, RECORDED, HINDSIGHT, SIMULATED.

## 11. What only the team can do

Past winners made real contact during the event: phone calls, a field test. Ours:

1. Phone three to five growers or one extension office in Sikar or Jhunjhunu district. Ask: when did frost last hit you; how did you find out it was coming; what did you do; would a voice message at sunset have helped; who would you want told if you did not answer.
2. With permission, use one quote and one first name in the video and README.
3. Have a Hindi speaker from the region read every message aloud and correct it.
4. If frost is forecast on any night of the event, enrol real fields and let the live system run.

## 12. What gets submitted

- **Repository**: README with the one-line pitch, the live link, the video, "Where AWS fits", an architecture diagram, how to run it locally, the scoreboard, limits, sources, and the AI tools used.
- **Video**, under three minutes, with chapters:
  - 0:00 the hook: this week's forecast against this week's thermometer;
  - 0:20 the farmer's phone: the voice note, the Tonight page, one tap;
  - 1:10 the neighbour relay and the helper's register;
  - 1:40 the replay: calibrated on 2024, tested on this week; then the miss;
  - 2:20 where AWS fits, with the Step Functions run on screen;
  - 2:45 limits and the link.
- **Writeup**: the problem, the build, where AWS fits, AI tools used.
- **Blog post** on AWS Builder Center: what broke, honest limits, measured cost. There is a separate prize for these.

## 13. Calibration and replay data

Dated station minimums gathered in research. Each needs its source re-checked when it is entered.

| Date (morning of) | Place | Station minimum (°C) | Source |
|---|---|---|---|
| 15 Jan 2023 | Fatehpur | −4.7 | Tribune / Down To Earth |
| 15 Jan 2023 | Churu | −2.5 | IMD release 15 Jan 2023 |
| 15 Jan 2023 | Faridkot | −1.0 | [Tribune](https://www.tribuneindia.com/news/nation/icy-winds-lash-region-minus-1%c2%b0c-in-faridkot-470680) |
| 11 Jan 2024 | Sikar | −0.5 | [IMD release](https://internal.imd.gov.in/press_release/20240111_pr_2744.pdf) |
| 11 Jan 2024 | Fatehpur (research farm) | −1.7 | news report |
| 13 Jan 2024 | Narnaul | 3.0 | [IMD release](https://internal.imd.gov.in/press_release/20240113_pr_2750.pdf) |
| 14 Jan 2024 | SBS Nagar | 0.0 | [Tribune](https://www.tribuneindia.com/news/punjab/at-0%C2%B0c-sbs-nagar-coldest-in-region-581266) |
| 14 Jan 2024 | Narnaul | 2.0 | [IMD release](https://internal.imd.gov.in/press_release/20240114_pr_2751.pdf) |
| 14 Jan 2024 | Ludhiana | 2.5 | IMD release |
| 11 Dec 2024 | Fatehpur | −1.0 | news reports |
| 14 Dec 2024 | Fatehpur | −1.3 | [Tribune](https://www.tribuneindia.com/news/india/severe-cold-wave-engulfs-parts-of-rajasthan-fatehpur-records-minus-1-3c/amp) |
| 14 Dec 2024 | Hisar | 1.7 | [Tribune](https://www.tribuneindia.com/news/haryana/frost-damages-mustard-vegetable-crops-farmers-seek-relief/amp) |
| 15 Dec 2024 | Fatehpur | −1.2 | [Devdiscourse](https://www.devdiscourse.com/article/science-environment/3194622-rajasthan-faces-cold-wave-fatehpur-records-sub-zero-temperature) |
| 11 Jan 2026 | Pilani | 1.2 | [The Week](https://www.theweek.in/wire-updates/national/2026/01/12/near-zero-temperatures-freeze-rajasthan-haryana-gurugram-sees-frost-with-low-of-0.6-deg-c.html) |
| 12 Jan 2026 | Gurugram | 0.6 | The Week |
| 12 Jan 2026 | Bathinda | 0.6 | The Week |
| 12 Jan 2026 | Fatehpur | −0.4 | The Week |
| 12 Jan 2026 | Narnaul | 1.2 | The Week |
| 12 Jan 2026 | Churu | 1.3 | The Week |
| 14 Dec 2026 | Fatehpur | 0.1 | [ThePrint](https://theprint.in/india/cold-wave-frost-warning-in-parts-of-rajasthan-as-mercury-dips-to-0-1-degrees-celsius/3125971/) |
| 15 Dec 2026 | Fatehpur | −0.4 | [Kheti Junction](https://khetijunction.com/rajasthan-weather-today-fatehpur-cold-alert/) |
| 15 Dec 2026 | Sikar | 1.0 | same |

Weather archive findings *(night-before check)*:

- Day-before forecasts are archived from about mid-January 2024. Nothing earlier can be replayed as a true forecast.
- Across four winters the archive shows 2–5 near-freezing nights a winter in the Jalandhar–Hoshiarpur belt, and almost none at Agra, Farrukhabad or Kannauj.
- Winter 2024–25 was mild in Punjab; Pehra would have made almost no calls there.
- The forecast for 17–31 December 2026 shows lows of 6–13°C at every place checked, before any correction. With Fatehpur's gap, the first nights of the event may still be close to a call there.

## 14. Open items

**For the team to decide in the morning**

1. **Region.** The data moved the story from potato growers in Punjab to vegetable and mustard growers in Shekhawati, because the frost is here this week, the forecast gap is largest and verified, and the voice we can make is Hindi. Potato stays as a supported crop and as two replay nights. If the team prefers Punjab potato as the lead, the engine and app are the same; the story, the seed data and the cloth change.
2. **Name.** Pehra is my proposal.
3. **Who phones the growers** (section 11), and who reads the Hindi.
4. **The AWS account**: which region it allows; install the AWS command-line tool; credentials. Until then the build is local.
5. **The Telegram bot token**, kept out of the repository.

**Not verified, to check while building**

- Bandhani and mandana motifs and colours in section 9 come from general knowledge. Check them against reference photographs, and ask someone from the region whether anything reads as wrong or as belonging to a ceremony.
- No advisory wording specific to Haryana was found.
- Lohri and Makar Sankranti 2027 differ by a day between calendars. They are not used.
- Whether the frost reading of 0.1°C at Fatehpur belongs to the morning of 14 December needs the source re-read.

**Left to the builder:** table key design, component breakdown, test names, the exact shape of the trace, the reminder wording, the scrubber's easing.
