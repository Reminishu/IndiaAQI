// Live AQI snapshot for every CPCB monitor and city in India, with a data-confidence score per monitor.
// Used both by the Netlify function (live.mjs) and from the command line:
//   node aqi-core.mjs <out_dir>        writes live_cities.json and live_stations.json as {rows, meta}
// Inputs: CPCB's public live feed, and hourly weather from Open-Meteo (no keys, no personal data).

import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export const FEED_URL ="https://airquality.cpcb.gov.in/caaqms/iit_rss_feed_with_coordinates";
export const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";
const UA = "Mozilla/5.0 (compatible; aqi-dashboard/1.0)";

// The six places of the original comparison. North Lakhimpur has no CPCB monitor: Sivasagar stands in for it.
const FOCUS = { "Delhi|Delhi": "Delhi", "Haryana|Gurugram": "Gurgaon", "Uttar Pradesh|Noida": "Noida",
  "Assam|Guwahati": "Guwahati", "Karnataka|Bengaluru": "Bangalore", "Assam|Sivasagar": "North Lakhimpur" };

const US_PM25 = [[0, 9.0, 0, 50], [9.0, 35.4, 50, 100], [35.4, 55.4, 100, 150], [55.4, 125.4, 150, 200], [125.4, 225.4, 200, 300], [225.4, 325.4, 300, 500]];
const US_PM10 = [[0, 54, 0, 50], [54, 154, 50, 100], [154, 254, 100, 150], [254, 354, 150, 200], [354, 424, 200, 300], [424, 604, 300, 500]];
const IN_PM25 = [[0, 30, 0, 50], [30, 60, 50, 100], [60, 90, 100, 200], [90, 120, 200, 300], [120, 250, 300, 400], [250, 380, 400, 500]];
const IN_PM10 = [[0, 50, 0, 50], [50, 100, 50, 100], [100, 250, 100, 200], [250, 350, 200, 300], [350, 430, 300, 400], [430, 510, 400, 500]];
const POLLUTANTS = ["PM2.5", "PM10", "NO2", "SO2", "CO", "OZONE", "NH3"];

const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function usIndex(c, bps) {
  if (c == null) return null;
  for (const [clo, chi, ilo, ihi] of bps) if (c <= chi) return ilo + (ihi - ilo) * (Math.max(c, clo) - clo) / (chi - clo);
  return 500;
}

// The feed's pollutant min/max/avg are India AQI sub-indices, not concentrations:
// turn the 24-hour average sub-index back into a concentration with the India breakpoints.
export function conc(sub, bps) {
  if (sub == null) return null;
  for (const [clo, chi, ilo, ihi] of bps) if (sub <= ihi) return clo + (chi - clo) * (sub - ilo) / (ihi - ilo);
  return bps[bps.length - 1][1];
}

function num(v) {
  if (v == null || v === "" || v === "NA") return null;
  const x = Number(v);
  return Number.isFinite(x) && x >= 0 ? x : null;
}

const indiaCat = (a) => (a == null ? null : a <= 50 ? "Good" : a <= 100 ? "Satisfactory" : a <= 200 ? "Moderate" : a <= 300 ? "Poor" : a <= 400 ? "Very poor" : "Severe");
const usCat = (a) => (a == null ? null : a <= 50 ? "Good" : a <= 100 ? "Moderate" : a <= 150 ? "Unhealthy for sensitive groups" : a <= 200 ? "Unhealthy" : a <= 300 ? "Very unhealthy" : "Hazardous");
const grade = (s) => (s >= 85 ? "High" : s >= 70 ? "Good" : s >= 50 ? "Fair" : "Low");

// "17-12-2026 02:00:00" in IST -> Date
function parseIst(s) {
  const m = /^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(s || "");
  if (!m) return null;
  return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]) - 330 * 60000);
}
const istIso = (d) => (d ? new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 19) + "+05:30" : null);

function km(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const inIndia = (lat, lon) => lat >= 6 && lat <= 38 && lon >= 67 && lon <= 98;
const MAX_CELLS = 600;
export const cellOf = (lat, lon) => `${(Math.round(lat * 2) / 2).toFixed(1)},${(Math.round(lon * 2) / 2).toFixed(1)}`;

async function getJson(url, ms) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`);
    // Read at most 20 MB, so a broken or hostile answer can't exhaust memory.
    const MAX = 20e6;
    if (Number(r.headers.get("content-length")) > MAX) throw new Error("answer too large");
    const reader = r.body.getReader(), parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX) { await reader.cancel(); throw new Error("answer too large"); }
      parts.push(value);
    }
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } finally { clearTimeout(t); }
}

export const fetchFeed = (ms = 20000) => getJson(FEED_URL, ms);

// Weather for the last 24 hours on a 0.5-degree grid: mean humidity, total rain, mean wind, peak temperature.
export async function fetchWeather(cells, now = new Date(), ms = 15000) {
  // Only cells inside India, and at most MAX_CELLS, to keep Open-Meteo usage bounded.
  const out = {}, list = [...cells].filter((c) => { const [a, b] = c.split(",").map(Number); return inIndia(a, b); }).slice(0, MAX_CELLS);
  const chunks = [];
  for (let i = 0; i < list.length; i += 100) chunks.push(list.slice(i, i + 100));
  await Promise.all(chunks.map(async (chunk) => {
    const lat = chunk.map((c) => c.split(",")[0]).join(","), lon = chunk.map((c) => c.split(",")[1]).join(",");
    const q = new URLSearchParams({ latitude: lat, longitude: lon, hourly: "relative_humidity_2m,precipitation,wind_speed_10m,temperature_2m",
      past_days: "1", forecast_days: "1", timezone: "GMT" });
    let res = await getJson(`${WEATHER_URL}?${q}`, ms);
    if (!Array.isArray(res)) res = [res];
    res.forEach((w, i) => {
      const h = w && w.hourly; if (!h || !Array.isArray(h.time)) return;
      const lo = now.getTime() - 24 * 3600e3, idx = [];
      h.time.forEach((t, j) => { const ts = Date.parse(t + "Z"); if (ts > lo && ts <= now.getTime()) idx.push(j); });
      const pick = (k) => idx.map((j) => h[k] && h[k][j]).filter((v) => typeof v === "number");
      const rh = pick("relative_humidity_2m"), pr = pick("precipitation"), ws = pick("wind_speed_10m"), tt = pick("temperature_2m");
      if (!rh.length) return;
      out[chunk[i]] = { rh: r1(mean(rh)), rain: r1(pr.reduce((s, v) => s + v, 0)), wind: r1(mean(ws)), tmax: r1(Math.max(...tt)) };
    });
  }));
  return out;
}

// The confidence score: how far a monitor's current reading can be trusted, 0-100. See the dashboard's methodology.
function scoreStation(s, neighbours, w) {
  const issues = [];
  // 1. Reporting (35). The feed stamps every monitor with the same update time, so what shows a monitor is
  // reporting is whether it has values: a 24-hour average per pollutant, and a value for the latest hour.
  let rep = 0;
  if (s.india_aqi == null) issues.push("no AQI in the last 24 h");
  else {
    rep = (s.has_pm25 ? 8 : 0) + (s.has_pm10 ? 7 : 0) + 2 * s.other_pollutants + (s.hourly_pm25 ? 5 : 0) + (s.hourly_pm10 ? 5 : 0);
    if (!s.has_pm25) issues.push("no PM2.5"); if (!s.has_pm10) issues.push("no PM10");
    if (s.pollutants_reported < 7) issues.push(`${s.pollutants_reported} of 7 pollutants`);
    if ((s.has_pm25 && !s.hourly_pm25) || (s.has_pm10 && !s.hourly_pm10)) issues.push("missed the latest hour");
  }
  // 2. Internal consistency (20).
  let con = 20;
  if (s.flags.range) { con -= 6; issues.push("24-h average outside its own min-max"); }
  if (s.flags.flat) { con -= 8; issues.push("PM reading flat for 24 h (possible stuck sensor)"); }
  if (s.flags.pm_ratio) { con -= 6; issues.push("PM2.5 above PM10 (physically implausible)"); }
  if (s.flags.zero) { con -= 6; issues.push("PM reading of zero"); }
  if (s.flags.aqi) { con -= 3; issues.push("AQI doesn't match its sub-indices"); }
  con = Math.max(0, con);
  // 3. Agreement with monitors within 30 km (25): ratio of its PM2.5 to their median.
  let nb = 12;
  if (s.pm25 == null) { nb = 0; }
  else if (!neighbours.length) issues.push("no monitor within 30 km to cross-check");
  else {
    const d = Math.abs(Math.log2(Math.max(s.pm25, 1) / Math.max(s.neighbour_median_pm25, 1)));
    nb = d <= 0.26 ? 25 : d <= 0.42 ? 21 : d <= 0.74 ? 14 : d <= 1 ? 8 : d <= 1.58 ? 3 : 0;
    if (d > 0.74) issues.push(`PM2.5 ${s.pm25 > s.neighbour_median_pm25 ? "far above" : "far below"} nearby monitors`);
    else if (d > 0.42) issues.push(`PM2.5 ${s.pm25 > s.neighbour_median_pm25 ? "above" : "below"} nearby monitors`);
  }
  // 4. Conditions (20): weather over the last 24 h that makes PM readings less certain or less representative.
  let cond = 14;
  if (w) {
    cond = 20;
    if (w.rh >= 90) { cond -= 8; issues.push(`very humid (${Math.round(w.rh)}% avg)`); }
    else if (w.rh >= 80) { cond -= 5; issues.push(`humid (${Math.round(w.rh)}% avg)`); }
    else if (w.rh >= 70) { cond -= 2; issues.push(`fairly humid (${Math.round(w.rh)}% avg)`); }
    if (w.rain >= 10) { cond -= 5; issues.push(`heavy rain (${w.rain} mm)`); }
    else if (w.rain >= 2) { cond -= 2; issues.push(`rain (${w.rain} mm)`); }
    if (w.wind >= 25) { cond -= 3; issues.push(`windy (${Math.round(w.wind)} km/h avg)`); }
    else if (w.wind < 4) { cond -= 3; issues.push("near-still air"); }
    if (w.tmax >= 42) { cond -= 2; issues.push(`extreme heat (${Math.round(w.tmax)} °C)`); }
    cond = Math.max(0, cond);
  } else issues.push("no weather data");
  // A monitor with no AQI in the last 24 h has nothing to trust: it scores 0.
  if (s.india_aqi == null) {
    return { score: 0, grade: "Not reporting", s_reporting: null, s_consistency: null, s_neighbours: null, s_conditions: null, issues: "no AQI in the last 24 h" };
  }
  const score = Math.round(rep + con + nb + cond);
  return { score, grade: grade(score), s_reporting: rep, s_consistency: con, s_neighbours: nb, s_conditions: cond,
    issues: issues.join("; ") };
}

export function buildLive(feed, weather, now = new Date()) {
  const stations = [];
  for (const st of feed.country || []) for (const c of st.citiesInState || []) for (const s of c.stationsInCity || []) {
    const pol = Object.fromEntries((s.pollutants || []).map((p) => [p.indexId, p]));
    const avg = (k) => num(pol[k] && pol[k].avg), mn = (k) => num(pol[k] && pol[k].min), mx = (k) => num(pol[k] && pol[k].max);
    const hr = (k) => num(pol[k] && pol[k].Hourly_sub_index);
    const sub25 = avg("PM2.5"), sub10 = avg("PM10");
    const pm25 = r1(conc(sub25, IN_PM25)), pm10 = r1(conc(sub10, IN_PM10));
    const aqi = num(s.airQualityIndexValue);
    const upd = parseIst(s.lastUpdate);
    const hrs = upd ? Math.max(0, (now - upd) / 3600e3) : null;
    const reported = POLLUTANTS.filter((k) => avg(k) != null);
    const subs = reported.map(avg);
    const flags = {
      range: reported.some((k) => mn(k) != null && mx(k) != null && (avg(k) < mn(k) - 1 || avg(k) > mx(k) + 1)),
      flat: ["PM2.5", "PM10"].some((k) => avg(k) != null && avg(k) > 0 && mn(k) != null && mn(k) === mx(k)),
      pm_ratio: pm25 != null && pm10 != null && pm10 > 0 && pm25 > pm10 * 1.1,
      zero: (sub25 === 0) || (sub10 === 0),
      aqi: aqi != null && subs.length >= 3 && Math.abs(aqi - Math.max(...subs)) > 1,
    };
    const us = [usIndex(pm25, US_PM25), usIndex(pm10, US_PM10)].filter((v) => v != null);
    const lat = Number(s.latitude), lon = Number(s.longitude);
    const str = (v) => String(v ?? "");
    stations.push({ state: str(st.stateId), city: str(c.cityId), station: str(s.stationName), site_id: str(s.siteId),
      lat: Number.isFinite(lat) ? lat : null, lon: Number.isFinite(lon) ? lon : null,
      last_update: istIso(upd), fresh: hrs != null && hrs <= 24 && aqi != null,
      india_aqi: aqi, india_category: indiaCat(aqi), us_aqi: us.length ? Math.round(Math.max(...us)) : null,
      predominant: s.predominantParameter || null, pm25, pm10,
      pollutants_reported: reported.length, has_pm25: sub25 != null, has_pm10: sub10 != null,
      hourly_pm25: hr("PM2.5") != null, hourly_pm10: hr("PM10") != null,
      other_pollutants: reported.filter((k) => k !== "PM2.5" && k !== "PM10").length, flags });
  }
  stations.forEach((s) => { s.us_category = usCat(s.us_aqi); });
  // Neighbours: other fresh monitors within 30 km that report PM2.5.
  const withPm = stations.filter((s) => s.fresh && s.pm25 != null && s.lat != null);
  for (const s of stations) {
    const nb = s.lat == null ? [] : withPm.filter((o) => o !== s && km(s, o) <= 30);
    s.neighbours = nb.length;
    s.neighbour_median_pm25 = nb.length ? r1(median(nb.map((o) => o.pm25))) : null;
    const w = s.lat == null ? null : weather[cellOf(s.lat, s.lon)] || null;
    s.humidity_24h = w ? w.rh : null; s.rain_24h_mm = w ? w.rain : null; s.wind_24h_kmh = w ? w.wind : null; s.temp_max_24h = w ? w.tmax : null;
    Object.assign(s, scoreStation(s, nb, w));
    s.focus = FOCUS[s.state + "|" + s.city] || null;
    delete s.flags; delete s.has_pm25; delete s.has_pm10; delete s.other_pollutants; delete s.hourly_pm25; delete s.hourly_pm10;
  }
  // Cities: the mean of their live monitors.
  const byCity = new Map();
  for (const s of stations) { const k = s.state + "|" + s.city; if (!byCity.has(k)) byCity.set(k, []); byCity.get(k).push(s); }
  const cities = [];
  for (const [k, ss] of byCity) {
    const [state, city] = k.split("|");
    const live = ss.filter((s) => s.fresh && s.india_aqi != null);
    // monitor_score: the mean confidence score of the city's reporting monitors.
    const base = { state, city, focus: FOCUS[k] || null, stations: ss.length, stations_live: live.length,
      monitor_score: live.length ? Math.round(mean(live.map((s) => s.score))) : null };
    if (!live.length) {
      const lu = ss.map((s) => s.last_update).filter(Boolean).sort().pop() || null;
      cities.push({ ...base, india_aqi: null, india_category: null, us_aqi: null, us_category: null, pm25: null, pm10: null,
        predominant: null, last_update: lu, lat: null, lon: null });
      continue;
    }
    const ia = Math.round(mean(live.map((s) => s.india_aqi)));
    const p25 = live.map((s) => s.pm25).filter((v) => v != null), p10 = live.map((s) => s.pm10).filter((v) => v != null);
    const pm25 = p25.length ? r1(mean(p25)) : null, pm10 = p10.length ? r1(mean(p10)) : null;
    const us = [usIndex(pm25, US_PM25), usIndex(pm10, US_PM10)].filter((v) => v != null);
    const ua = us.length ? Math.round(Math.max(...us)) : null;
    const preds = live.map((s) => s.predominant).filter(Boolean);
    const counts = {}; preds.forEach((p) => { counts[p] = (counts[p] || 0) + 1; });
    cities.push({ ...base, india_aqi: ia, india_category: indiaCat(ia), us_aqi: ua, us_category: usCat(ua), pm25, pm10,
      predominant: preds.length ? Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b))[0] : null,
      last_update: live.map((s) => s.last_update).sort().pop(),
      lat: Math.round(mean(live.map((s) => s.lat)) * 1e4) / 1e4, lon: Math.round(mean(live.map((s) => s.lon)) * 1e4) / 1e4 });
  }
  return { cities, stations };
}

// Fetch everything and build. Weather is optional: without it the conditions part of the score is neutral.
export async function buildNow({ feedMs, weatherMs, weatherCache, feed } = {}) {
  const now = new Date();
  feed = feed || await fetchFeed(feedMs);
  const cells = new Set();
  for (const st of feed.country || []) for (const c of st.citiesInState || []) for (const s of c.stationsInCity || []) {
    const lat = Number(s.latitude), lon = Number(s.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon)) cells.add(cellOf(lat, lon));
  }
  let weather = {}, weatherNote = "Open-Meteo hourly weather, last 24 h, 0.5° grid";
  if (weatherCache && weatherCache.at && now - new Date(weatherCache.at) < 3 * 3600e3) weather = weatherCache.data;
  else {
    try { weather = await fetchWeather(cells, now, weatherMs); }
    catch (e) { weatherNote = "weather unavailable: " + e.message; }
  }
  return { now, weather, weatherNote, ...buildLive(feed, weather, now) };
}

// Command line: node aqi-core.mjs <out_dir> [saved_feed.json]
const isMain = typeof process !== "undefined" && process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain && process.argv[2]) main().catch((e) => { console.error(e); process.exit(1); });

async function main() {
  const fs = await import("node:fs"), path = await import("node:path"), os = await import("node:os");
  const out = process.argv[2];
  fs.mkdirSync(out, { recursive: true });
  // Write to a temporary file, then rename, so a reader never sees a half-written file.
  const put = (p, text) => { fs.writeFileSync(p + ".tmp", text); fs.renameSync(p + ".tmp", p); };
  const cachePath = path.join(os.tmpdir(), "aqi-weather-cache.json");
  let cache = null;
  try { cache = JSON.parse(fs.readFileSync(cachePath, "utf8")); } catch { /* first run */ }
  const saved = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], "utf8")) : null;
  const r = await buildNow({ weatherCache: cache, feed: saved });
  if (Object.keys(r.weather).length && !(cache && cache.data === r.weather)) put(cachePath, JSON.stringify({ at: r.now.toISOString(), data: r.weather }));
  const code = fs.readFileSync(fileURLToPath(import.meta.url), "utf8");
  const meta = [{ label: "aqi-core.mjs", value: code, type: "code", lang: "javascript" },
    { label: "Input", value: FEED_URL }, { label: "Weather", value: r.weatherNote },
    { label: "Built at", value: istIso(r.now) }];
  put(path.join(out, "live_cities.json"), JSON.stringify({ rows: r.cities, meta }));
  put(path.join(out, "live_stations.json"), JSON.stringify({ rows: r.stations, meta }));
  const live = r.cities.filter((c) => c.india_aqi != null).length;
  console.log(`cities ${r.cities.length} live ${live} stations ${r.stations.length} fresh ${r.stations.filter((s) => s.fresh).length} weather_cells ${Object.keys(r.weather).length}`);
  for (const c of r.cities) if (c.focus) console.log(c.focus, c.india_aqi, c.us_aqi, c.last_update, c.stations_live, "monitor score", c.monitor_score);
  const g = {}; r.stations.forEach((s) => { g[s.grade] = (g[s.grade] || 0) + 1; });
  console.log("grades", JSON.stringify(g));
}
