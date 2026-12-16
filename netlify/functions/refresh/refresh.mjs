// Scheduled every 10 minutes. Rebuilds the stored live data only when CPCB may have a newer hour than the one
// stored, so CPCB and Open-Meteo are asked about once an hour (a few more times when CPCB publishes late).
import { readLive, hasCurrentHour, rebuild } from "../../lib/live-store.mjs";

export default async () => {
  const now = new Date();
  const live = await readLive();
  if (hasCurrentHour(live, now)) {
    console.log("up to date:", live.data_hour);
    return;
  }
  try {
    const fresh = await rebuild({ feedMs: 20000, weatherMs: 6000 });
    console.log("rebuilt:", fresh.data_hour, "cities", fresh.cities.length, "stations", fresh.stations.length);
  } catch (e) {
    console.error("refresh failed:", e && e.message);
  }
};

export const config = { schedule: "*/10 * * * *" };
