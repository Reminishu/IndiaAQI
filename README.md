# Live air quality across India — Netlify site

A static dashboard plus one server function (`/api/live`). It shows:

- live India and US AQI for every city with a government (CPCB) monitor;
- every monitor with a 0–100 confidence score for its current reading;
- 3-year monthly trends, Dec 2023 – Nov 2026;
- ease of living (Ease of Living Index 2020) against clean air.

There are no API keys, logins or build step, and no npm dependencies.

## Two ways to deploy

**1. Live: Netlify CLI or Git (recommended).** Only these deploys run the server function, and the data then updates every hour by itself. Nothing for you to schedule or redeploy.

- CPCB publishes new figures each hour, usually 5–10 minutes past the hour (IST).
- The function fetches the feed and Netlify's CDN keeps the result until 12 minutes past the next hour. The first request after that rebuilds it.
- If CPCB is late, it tries again every 5 minutes until the new hour appears.
- An open page asks for new data every 10 minutes, and whenever its tab comes back into view. The top line shows which hour's figures are on screen and when the next ones are due.
- With no visitors nothing is fetched, but the first visitor always gets the current hour.

```
npm install -g netlify-cli
netlify login
cd <this folder>
netlify deploy --prod
```

When asked, create a new site. Netlify reads `netlify.toml`: it publishes this folder and deploys `netlify/functions/live`. Alternatively, push the folder to a GitHub repository and import it in Netlify (Add new site → Import an existing project); no build command is needed.

**2. Snapshot only: drag and drop.** Drag this folder, or the zip, onto https://app.netlify.com/drop. Drag-and-drop deploys ignore server functions. The page then shows the saved snapshot in `data/` and says so at the top, and it does not update until you deploy again.

The browser can't read CPCB's feed directly, because CPCB doesn't allow other websites to. That is why live data needs the server function.

## What's here

| Path | What it is |
|---|---|
| `index.html`, `assets/` | The page: d3 v7.9.0 (ISC licence), the dashboard code, and a small runtime shim. |
| `data/` | City trends, monthly history, Ease of Living scores, and the snapshot of live data used when the function isn't available. |
| `netlify/functions/live/` | `live.mjs` is the `/api/live` handler. `aqi-core.mjs` fetches the feed and weather and computes everything. |
| `_headers` | Security headers, including a strict Content-Security-Policy: only this site's own scripts and styles, no inline code, no third-party requests from the browser. |
| `_redirects` | Keeps the function source and this README from being served as files. |

To rebuild the snapshot locally (Node 18 or later):

```
node netlify/functions/live/aqi-core.mjs data
```

It keeps fetched weather for 3 hours in a file in your system's temporary folder, outside the site.

## Things to know

- **Usage limits.** Each cache miss makes one request to CPCB and about three to Open-Meteo, covering about 240 locations. Open-Meteo's free tier is for non-commercial use, up to 10,000 location-calls a day. One rebuild an hour keeps usage near 6,000 a day, a little more on hours when CPCB is late. For commercial use, get an Open-Meteo plan, or remove the weather part. Without weather, the conditions part of the score is neutral. Netlify's free plan includes 125,000 function calls a month.
- **When things fail.** If CPCB is down, `/api/live` answers 502 and the page falls back to the snapshot. If Open-Meteo is down, the scores are built without weather.
- **What the confidence score is.** This dashboard's own screening score, not an official calibration audit; the page's methodology section explains every part.
- **Data credits.** Air quality: Central Pollution Control Board. Weather: Open-Meteo.com (CC BY 4.0). Ease of Living: Ministry of Housing and Urban Affairs, 2020.
