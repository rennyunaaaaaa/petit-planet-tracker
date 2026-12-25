// Short transfer codes. Rather than the save written out in full (every ticked name spelled out, and the
// profile picture), a code is a few bytes: one bit per task, neighbour and Omnidex entry, in the fixed order of
// data/codebook.js, plus the name, server, streak and your own tasks. The bytes are compressed and written in
// URL-safe base64, so a typical code is well under 300 characters. The picture isn't included.
//
// Layout (version 2): version, game day, server, Catch now conditions, dismissed tips, name, streak days,
// then bit lists (each led by its length, so a longer list in a later version still reads): today's ticks,
// neighbours visited, hidden and "Not today" flags, your own tasks and their ticks, then each Omnidex
// category and the Radiant ticks.
import { CODEBOOK } from "../data/codebook.js";
import { OMNIDEX } from "../data/omnidex.js";
import { TASKS, NEIGHBOURS } from "../data/tasks.js";
import { SERVER_IDS } from "./time.js";
import { blankUser } from "./user.js";

const VERSION = 2;
const EPOCH = Date.UTC(2026, 0, 1);
const HISTORY_DAYS = 90;
const TIPS = ["editTip", "scanTip"];
const SEASONS = ["Spring", "Summer", "Winter"], TIMES = ["Daytime", "Nighttime"], WEATHERS = ["Clear", "Rainy", "Snowy"];
const CATS = OMNIDEX.map((c) => c.id);

/** The code's order for a list: the codebook's, then anything newer it doesn't have yet, A to Z. */
function order(book, current) {
  const known = new Set(book);
  return [...book, ...current.filter((x) => !known.has(x)).sort()];
}
const LISTS = {
  tasks: () => order(CODEBOOK.tasks, TASKS.flatMap((g) => g.items.map((t) => t.id))),
  neighbours: () => order(CODEBOOK.neighbours, NEIGHBOURS),
  ...Object.fromEntries(CATS.map((id) => [id, () => order(CODEBOOK[id] || [],
    OMNIDEX.find((c) => c.id === id).sections.flatMap((s) => s.groups.flatMap((g) => g.names)))])),
};

const dayNum = (day) => Math.round((Date.parse(day) - EPOCH) / 864e5);
const dayStr = (n) => new Date(EPOCH + n * 864e5).toISOString().slice(0, 10);

// ---------- Bytes ----------
class Writer {
  bytes = [];
  byte(b) { this.bytes.push(b & 255); }
  uint(n) { do { let b = n & 127; n >>>= 7; if (n) b |= 128; this.byte(b); } while (n); }
  text(s) { const b = new TextEncoder().encode(s); this.uint(b.length); this.bytes.push(...b); }
  bits(flags) {
    this.uint(flags.length);
    for (let i = 0; i < flags.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8 && i + j < flags.length; j++) if (flags[i + j]) b |= 1 << j;
      this.byte(b);
    }
  }
}
class Reader {
  constructor(bytes) { this.b = bytes; this.i = 0; }
  byte() { if (this.i >= this.b.length) throw new Error("short"); return this.b[this.i++]; }
  uint() { let n = 0, shift = 0, b; do { b = this.byte(); n += (b & 127) * 2 ** shift; shift += 7; } while (b & 128); return n; }
  text() { const n = this.uint(); const s = new TextDecoder().decode(this.b.slice(this.i, this.i + n)); this.i += n; return s; }
  bits() {
    const n = this.uint(), out = [];
    for (let i = 0; i < n; i += 8) { const b = this.byte(); for (let j = 0; j < 8 && i + j < n; j++) out.push(!!(b & (1 << j))); }
    return out;
  }
}

async function squeeze(bytes, mode) {
  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(mode === "in" ? new CompressionStream("deflate-raw") : new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
const toBase64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64Url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

// ---------- Codes ----------
/** A short code holding this user's progress. */
export async function makeCode(u) {
  const w = new Writer(), tasks = LISTS.tasks(), nbs = LISTS.neighbours();
  const daily = [...tasks, ...nbs.map((n) => "nb:" + n)];
  w.byte(VERSION);
  w.uint(Math.max(0, dayNum(u.day)));
  w.byte(Math.max(0, SERVER_IDS.indexOf(u.server)));
  const now = u.now || {};
  w.byte(Math.max(0, SEASONS.indexOf(now.season)) | Math.max(0, TIMES.indexOf(now.time)) << 2
    | Math.max(0, WEATHERS.indexOf(now.weather)) << 3 | (u.now ? 32 : 0));
  w.byte(TIPS.reduce((b, t, i) => b | (u.seen?.[t] ? 1 << i : 0), 0));
  w.text(u.name);
  // The streak only needs to know which days were finished: day 1 is yesterday, day 2 the day before, …
  w.bits(Array.from({ length: HISTORY_DAYS }, (_, k) => {
    const h = u.history[dayStr(dayNum(u.day) - 1 - k)];
    return !!h && h.total > 0 && h.done >= h.total;
  }));
  w.bits(tasks.map((id) => !!u.done[id]));
  w.bits(nbs.map((n) => !!u.nb[n]));
  w.bits(daily.map((k) => !!u.hidden[k]));
  w.bits(daily.map((k) => !!u.skip[k]));
  w.uint(u.custom.length);
  for (const c of u.custom) w.text(c.label);
  w.bits(u.custom.map((c) => !!u.customDone[c.id]));
  w.bits(u.custom.map((c) => !!u.skip["custom:" + c.id]));
  for (const id of CATS) { const have = id === "creatures" ? u.dex : u.omni[id] || {}; w.bits(LISTS[id]().map((n) => !!have[n])); }
  const radiant = u.omni.radiant || {};
  w.bits(LISTS.creatures().map((n) => !!radiant[n]));
  return toBase64Url(await squeeze(w.bytes, "in"));
}

/** Read a short code back into a saved user ({ user }), or throw if it isn't one. */
export async function readCode(code) {
  const r = new Reader(await squeeze(fromBase64Url(code.replace(/\s+/g, "")), "out"));
  if (r.byte() !== VERSION) throw new Error("version");
  const tasks = LISTS.tasks(), nbs = LISTS.neighbours(), daily = [...tasks, ...nbs.map((n) => "nb:" + n)];
  const day = dayStr(r.uint()), server = SERVER_IDS[r.byte()] || SERVER_IDS[0];
  const nowByte = r.byte(), tipByte = r.byte(), name = r.text();
  const u = blankUser(name);
  Object.assign(u, { day, server });
  if (nowByte & 32) u.now = { season: SEASONS[nowByte & 3] || SEASONS[0], time: TIMES[(nowByte >> 2) & 1], weather: WEATHERS[(nowByte >> 3) & 3] || WEATHERS[0] };
  TIPS.forEach((t, i) => { if (tipByte & (1 << i)) u.seen[t] = true; });
  const set = (obj, keys, flags) => flags.forEach((on, i) => { if (on && i < keys.length) obj[keys[i]] = true; });
  r.bits().forEach((full, k) => { if (full) u.history[dayStr(dayNum(day) - 1 - k)] = { done: 1, total: 1 }; });
  set(u.done, tasks, r.bits());
  set(u.nb, nbs, r.bits());
  set(u.hidden, daily, r.bits());
  set(u.skip, daily, r.bits());
  const n = r.uint();
  for (let i = 0; i < n; i++) u.custom.push({ id: "c" + i.toString(36) + Date.now().toString(36), label: r.text().slice(0, 80) });
  const ids = u.custom.map((c) => c.id);
  set(u.customDone, ids, r.bits());
  set(u.skip, ids.map((id) => "custom:" + id), r.bits());
  for (const id of CATS) set(id === "creatures" ? u.dex : (u.omni[id] = {}), LISTS[id](), r.bits());
  if (r.i < r.b.length) set(u.omni.radiant = {}, LISTS.creatures(), r.bits());
  return { user: u };
}
