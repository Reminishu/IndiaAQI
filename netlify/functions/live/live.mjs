// GET /api/live -> {built_at, data_hour, next_refresh_at, weather_note, cities, stations}
// Serves the latest build stored by the scheduled refresh (netlify/functions/refresh). CPCB's feed is slow from
// Netlify's servers, so visitors never wait on it: only on a brand-new site, before the first refresh, does this
// build once itself.
import { readLive, rebuild, nextRefresh } from "../../lib/live-store.mjs";

const json = (body, status, cdn) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": status === 200 ? "public, max-age=60" : "no-store",
    "netlify-cdn-cache-control": cdn,
    "x-content-type-options": "nosniff",
  },
});

export default async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  // A query string would make a separate CDN cache entry; send every variant to the one URL.
  const url = new URL(req.url);
  if (url.search) {
    return new Response(null, { status: 308, headers: { location: url.pathname, "cache-control": "public, max-age=3600" } });
  }
  let live = await readLive();
  if (!live) {
    try { live = await rebuild({ feedMs: 20000, weatherMs: 5000 }); }
    catch (e) {
      console.error("first build failed:", e && e.message);
      // Cache the failure for a minute, so an outage upstream isn't hit again by every visitor.
      return json({ error: "Live data is unavailable right now." }, 502, "public, durable, s-maxage=60");
    }
  }
  const now = new Date();
  // The stored copy is cheap to read, so the CDN keeps it for only 2 minutes: a new hour shows up quickly.
  return json({ ...live, next_refresh_at: nextRefresh(live, now).toISOString() }, 200, "public, durable, s-maxage=120");
};

export const config = { path: "/api/live" };
