# Live air quality across India — Netlify site

A static dashboard (`public/`) plus two Netlify functions. It shows:

- live India and US AQI for every city with a government (CPCB) monitor;
- every monitor with a 0–100 confidence score for its current reading;
- 3-year monthly trends, Dec 2023 – Nov 2026;
- ease of living (Ease of Living Index 2020) against clean air.

There are no API keys or logins. There is one small dependency, `@netlify/blobs`, Netlify's own storage library.

## How it stays live

- **`refresh` (scheduled, every 10 minutes):** if the stored figures aren't for the current hour (IST), it fetches CPCB's feed and Open-Meteo's weather, builds everything, and saves it in Netlify Blobs. So the data updates about once an hour, shortly after CPCB publishes, and is retried every 10 minutes when CPCB is late. Weather is reused for 3 hours. This runs on Netlify whether or not anyone is visiting.
- **`/api/live`:** serves the stored copy instantly. Only on a brand-new site, before the first refresh, does it build once itself.
- **The page** asks for new data every 10 minutes and when its tab comes back into view. The top line shows which hour's figures are on screen.

CPCB's feed can't be read by a browser on another website, and it is slow from Netlify's US servers. That is why the fetching happens in a background job rather than on each visit.

## Deploy or update

From this folder, in a terminal:

```
npm install
netlify deploy --prod
```

Use `npm install` the first time, and again after unzipping a new version. If you deployed an earlier version from another folder, link this one to the same site first with `netlify link`. Pushing this folder to GitHub and importing it in Netlify also works; Netlify then installs the dependency itself.

Drag-and-drop deploys don't run functions: the page then shows the saved snapshot in `public/data/` and says so at the top.

## What's here

| Path | What it is |
|---|---|
| `public/` | Everything visitors download: the page, d3 v7.9.0 (ISC licence), the dashboard code, and data. `_headers` sets a strict Content-Security-Policy. |
| `netlify/functions/refresh/` | The scheduled refresh. |
| `netlify/functions/live/` | The `/api/live` endpoint. |
| `netlify/lib/aqi-core.mjs` | Fetches the feed and weather and computes AQI, US AQI and monitor scores. |
| `netlify/lib/live-store.mjs` | Reads and writes the stored copy. |

To rebuild the fallback snapshot locally (Node 18 or later):

```
node netlify/lib/aqi-core.mjs public/data
```

## Things to know

- **Usage limits.**
  - Each rebuild makes one request to CPCB, plus about three to Open-Meteo every 3 hours, covering about 240 locations. That's about 2,000 Open-Meteo location-calls a day against a free limit of 10,000.
  - Open-Meteo's free tier is for non-commercial use.
  - The scheduled function runs 144 times a day, well within Netlify's free plan.
- **Checking it.** Logs for `refresh` are under Logs → Functions in Netlify. They say "up to date" or "rebuilt".
- **When things fail.** If CPCB is down, the last stored hour keeps being served, and the page's top line shows its time. If Open-Meteo is down, scores are built without weather.
- **What the confidence score is.** This dashboard's own screening score, not an official calibration audit; the page's methodology section explains every part.
- **Data credits.** Air quality: Central Pollution Control Board. Weather: Open-Meteo.com (CC BY 4.0). Ease of Living: Ministry of Housing and Urban Affairs, 2020.
