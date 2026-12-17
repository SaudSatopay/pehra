# Sources and account notes

## Weather data

| Source | Used for | Licence |
|---|---|---|
| [Open-Meteo Previous Runs API](https://open-meteo.com/en/docs/previous-runs-api) | The forecast as it stood a day earlier, for replays and calibration | CC BY 4.0 |
| [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api) | Hindsight weather for the January 2023 night | CC BY 4.0 |
| [Open-Meteo Forecast and Ensemble APIs](https://open-meteo.com/en/docs) | The live evening watch | CC BY 4.0 |
| [NOAA Global Summary of the Day](https://www.ncei.noaa.gov/products/land-based-station/global-summary-of-the-day) | Daily station minimums at Churu and Hisar, winter 2024–25 | Public domain |

## Station readings on reported frost nights

See `engine/data/stations.csv`. Every row carries the URL of the news report or India Meteorological Department release it came from.

## Account limits

Recorded as they are found.

| Check | Result | Date |
|---|---|---|
| AWS command-line tool and credentials on the build machine | Not installed yet; the build is local until they are | 17 Dec 2026 |
| Polly synthesis (Kajal, neural, Hindi) | Not yet tested | |
| Bedrock Converse (`apac.amazon.nova-lite-v1:0`) | Not yet tested | |
| Amplify Hosting app creation | Not yet tested | |
