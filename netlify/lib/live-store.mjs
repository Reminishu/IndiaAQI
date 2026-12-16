// Keeps the latest live build in Netlify Blobs, so visitors are served instantly and CPCB is asked
// only by the scheduled refresh (see netlify/functions/refresh), not on visitors' requests.
import { getStore } from "@netlify/blobs";
import { buildNow } from "./aqi-core.mjs";

const HOUR = 3600e3, IST = 330 * 60e3;
export const PUBLISH_LAG_MIN = 12;   // CPCB's hourly figures usually appear 5-10 minutes after the hour (IST).

const store = () => getStore({ name: "aqi-live", consistency: "strong" });

export async function readLive() {
  try { return await store().get("live", { type: "json" }); } catch (e) { console.error("read failed:", e && e.message); return null; }
}

// Start of the current hour in IST (India's hours begin at :30 UTC), as a Date.
const hourStartIst = (now) => new Date(Math.floor((now.getTime() + IST) / HOUR) * HOUR - IST);

// True when the stored figures are for the current IST hour already: nothing newer can exist yet.
export function hasCurrentHour(live, now = new Date()) {
  return !!(live && live.data_hour && new Date(live.data_hour) >= hourStartIst(now));
}

// When new figures should next be available: HH:12 IST after `now`, or in 10 minutes if this hour's are late.
export function nextRefresh(live, now = new Date()) {
  if (!hasCurrentHour(live, now)) return new Date(now.getTime() + 10 * 60e3);
  const ist = now.getTime() + IST;
  let next = Math.floor(ist / HOUR) * HOUR + PUBLISH_LAG_MIN * 60e3;
  if (next <= ist) next += HOUR;
  return new Date(next - IST);
}

// Fetch CPCB and the weather, build, and store. Weather is reused for 3 hours to keep Open-Meteo use low.
export async function rebuild({ feedMs = 20000, weatherMs = 8000 } = {}) {
  const s = store();
  let weatherCache = null;
  try { weatherCache = await s.get("weather", { type: "json" }); } catch { /* none yet */ }
  const r = await buildNow({ feedMs, weatherMs, weatherCache });
  if (!r.stations.length) throw new Error("empty feed");
  const live = {
    built_at: r.now.toISOString(),
    data_hour: r.stations.map((x) => x.last_update).filter(Boolean).sort().pop() || null,
    weather_note: r.weatherNote, cities: r.cities, stations: r.stations,
  };
  await s.setJSON("live", live);
  if (Object.keys(r.weather).length && !(weatherCache && weatherCache.data === r.weather)) {
    await s.setJSON("weather", { at: r.now.toISOString(), data: r.weather });
  }
  return live;
}
