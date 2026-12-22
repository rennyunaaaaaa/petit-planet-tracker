// Game time. The daily reset is at 06:00 server time, and each server keeps a fixed UTC offset
// all year (no daylight saving).
import { store, KEYS } from "./store.js";

export const HOUR = 3600e3;
const DAY = 24 * HOUR;
const RESET_HOUR = 6;

export const SERVERS = {
  america: { label: "America", utc: -5 },
  europe: { label: "Europe", utc: 1 },
  asia: { label: "Asia", utc: 8 },
  tw: { label: "TW, HK, MO", utc: 8 },
};
export const SERVER_IDS = Object.keys(SERVERS);
export const isServer = (id) => SERVER_IDS.includes(id);

/** Best guess at the player's server from their device's time zone. */
function guessServer() {
  let zone = "";
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {}
  if (/^Asia\/(Taipei|Hong_Kong|Macau)$/.test(zone)) return "tw";
  const offset = -new Date().getTimezoneOffset() / 60;
  return offset <= -2 ? "america" : offset <= 4.5 ? "europe" : "asia";
}

/** The server whose clock the tracker follows: the signed-in user's, else the last one used. */
export let activeServer = isServer(store.get(KEYS.server)) ? store.get(KEYS.server) : guessServer();
export function useServer(id) {
  activeServer = id;
  store.set(KEYS.server, id);
}

const shiftOf = (server) => (SERVERS[server].utc - RESET_HOUR) * HOUR;

/** The game day a moment belongs to on a server, as "YYYY-MM-DD" (it changes at 06:00 server time). */
export const dayKey = (t = Date.now(), server = activeServer) => new Date(t + shiftOf(server)).toISOString().slice(0, 10);

/** The moment of the next 06:00 server time. */
export function nextReset(t = Date.now(), server = activeServer) {
  const shift = shiftOf(server);
  return (Math.floor((t + shift) / DAY) + 1) * DAY - shift;
}

/** The day before a "YYYY-MM-DD" day. */
export const prevDay = (key) => new Date(Date.parse(key + "T00:00:00Z") - DAY).toISOString().slice(0, 10);

export const utcLabel = (server) => `UTC${server.utc < 0 ? "−" : "+"}${Math.abs(server.utc)}`;

/** A server's next reset in the player's own time, e.g. "2:00 PM". */
export const localReset = (id) => new Date(nextReset(Date.now(), id)).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
