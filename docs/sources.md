# Sources and account notes

## Weather data

| Source | Used for | Licence |
|---|---|---|
| [Open-Meteo Previous Runs API](https://open-meteo.com/en/docs/previous-runs-api) | The forecast as it stood a day earlier, for replays and calibration | CC BY 4.0 |
| [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api) | Hindsight weather for the January 2023 night | CC BY 4.0 |
| [Open-Meteo Forecast API](https://open-meteo.com/en/docs) | The live evening watch | CC BY 4.0 |
| [NOAA Global Summary of the Day](https://www.ncei.noaa.gov/products/land-based-station/global-summary-of-the-day) | Daily station minimums at Churu and Hisar, winter 2024–25 | Public domain |

The recorded replies are kept unchanged in `engine/data/recorded/` and `engine/data/daily/`, and `scripts/fetch_recorded.py` fetches them again.

## Thermometer readings

`engine/data/stations.csv` holds 52 dated station minimums. Every row carries the address of the India Meteorological Department release or news report it was taken from, and how sure it is: confirmed, unofficial, or with an unclear date. Where Fatehpur's two thermometers (the observatory and the research farm) both appear, one reading per morning is the reference (IMD first, then the state's weather centre) and the other is shown beside it, never scored.

The problem itself (crop losses, official warning wording, the end of the district agro-weather units, voice advisories) is sourced in the first table of [design.md](design.md).

## Fonts

[Anek Devanagari and Anek Latin](https://github.com/EkType/Anek), by the Anek Project Authors, under the SIL Open Font License 1.1 (no reserved font name). Taken from the `@fontsource-variable` packages and cut by `web/scripts/subset_fonts.py` to the weights, widths and characters Pehra uses; the licence is in `web/src/assets/fonts/OFL.txt`.

## Motion libraries

Loaded only by the site's own pages (the first page for now), after the page has drawn, and never by a farmer's page; nothing loads when the reader asks for reduced motion.

| Library | Used for | Licence |
|---|---|---|
| [GSAP](https://gsap.com/) 3.15 with ScrollTrigger and DrawSVGPlugin | Drawing the chalk pictures line by line, tying the score's knots, unrolling the printed border | [GSAP Standard "no charge" licence](https://gsap.com/standard-license) |
| [Lenis](https://github.com/darkroomengineering/lenis) 1.3 | Even, smooth scrolling of the long first page | MIT |

## Services

- **Amazon Polly**, voice Kajal (neural, Hindi), speaks every message and every spoken label.
- **Telegram Bot API** carries the voice notes and the farmer's taps.

## Account limits

Recorded as they are found.

| Check | Result | Date |
|---|---|---|
| AWS command-line tool and credentials on the build machine | Not installed yet; the build is local until they are | 17 Dec 2026 |
| Polly synthesis (Kajal, neural, Hindi) | Not yet tested | |
| Amplify Hosting app creation | Not yet tested | |
| Bedrock | Not used; messages are fixed text | 17 Dec 2026 |
