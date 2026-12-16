// GET /api/live -> {built_at, data_hour, next_refresh_at, weather_note, cities, stations}
// Fetches CPCB's live feed and Open-Meteo weather server-side (CPCB doesn't allow browsers on other sites to read
// its feed) and builds the city and monitor rows. Netlify's CDN keeps the answer until shortly after CPCB's next
// hourly update, so every visitor gets the current hour's data and CPCB is asked about once an hour.
import { buildNow } from "./aqi-core.mjs";

const HOUR = 3600e3, IST = 330 * 60e3;
const PUBLISH_LAG_MIN = 12;   // CPCB's hourly figures usually appear 5-10 minutes after the hour (IST).
const RETRY_S = 300;          // If this hour's figures aren't out yet, ask again in 5 minutes.

// The next HH:12 IST after `now`.
function nextPublish(now) {
  const ist = now.getTime() + IST;
  let next = Math.floor(ist / HOUR) * HOUR + PUBLISH_LAG_MIN * 60e3;
  if (next <= ist) next += HOUR;
  return new Date(next - IST);
}

export default async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  // A query string would make a separate CDN cache entry, so each new one would fetch CPCB and Open-Meteo again.
  // Send every variant to the one cached URL instead.
  const url = new URL(req.url);
  if (url.search) {
    return new Response(null, { status: 308, headers: { location: url.pathname, "cache-control": "public, max-age=3600" } });
  }
  try {
    const r = await buildNow({ feedMs: 6000, weatherMs: 2500 });
    if (!r.stations.length) throw new Error("empty feed");
    const latest = r.stations.map((s) => s.last_update).filter(Boolean).sort().pop();
    const dataHour = latest ? new Date(latest) : null;
    // Fresh: CPCB has published the figures for the current hour (or the previous one, within the lag).
    const fresh = dataHour && r.now - dataHour < HOUR + PUBLISH_LAG_MIN * 60e3;
    const next = fresh ? nextPublish(r.now) : new Date(r.now.getTime() + RETRY_S * 1000);
    const ttl = Math.max(60, Math.round((next - r.now) / 1000));
    const body = JSON.stringify({ built_at: r.now.toISOString(), data_hour: latest, next_refresh_at: next.toISOString(),
      weather_note: r.weatherNote, cities: r.cities, stations: r.stations });
    return new Response(body, {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "public, max-age=60",
        "netlify-cdn-cache-control": `public, durable, s-maxage=${ttl}`,
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    console.error("live build failed:", e && e.message);
    return new Response(JSON.stringify({ error: "Live data is unavailable right now." }), {
      status: 502,
      // Cache the failure for a minute, so an outage upstream isn't hit again by every visitor.
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
        "netlify-cdn-cache-control": "public, durable, s-maxage=60" },
    });
  }
};

export const config = { path: "/api/live" };
