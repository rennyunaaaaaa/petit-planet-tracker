// A user's saved progress, and the rules for counting it.
//
// Saved under userKey(name):
//   { v, name, server, day,            day = the game day the daily ticks below belong to
//     done, nb, customDone, skip,      today's ticks (tasks, neighbours, your own tasks) and "Not today"s
//     custom, hidden,                  your own tasks; tasks and neighbours hidden with "Edit list"
//     history,                         { day: { done, total } } for about 90 days, for the streak
//     dex, omni,                       Omnidex ticks (creatures in dex, other categories in omni[category])
//     seen,                            one-time tips already dismissed
//     backedUp,                        the day a backup code was last copied (or last suggested)
//     now }                            { season, time, weather } last set for the Omnidex's Out now filter
import { TASKS, NEIGHBOURS, RENAMED_NEIGHBOURS } from "../data/tasks.js";
import { OMNIDEX_RENAMED } from "../data/omnidex.js";
import { store, KEYS, normalise, userKey } from "./store.js";
import { activeServer, isServer, useServer, dayKey, prevDay } from "./time.js";
import { state } from "./state.js";

export const blankUser = (name) => ({
  v: 1, name, day: dayKey(), done: {}, nb: {}, customDone: {}, custom: [], hidden: {}, history: {}, dex: {}, omni: {},
  skip: {}, seen: {},
});

/** Open a username's progress (or start fresh), and remember them as the one to open next time. */
export function loadUser(name) {
  const saved = store.get(userKey(name));
  const u = Object.assign(blankUser(name.trim()), saved && typeof saved === "object" ? saved : {});
  ensureServer(u);
  migrateNames(u);
  rollDay(u);
  const users = store.get(KEYS.users) || [];
  if (!users.some((x) => normalise(x) === normalise(name))) { users.push(u.name); store.set(KEYS.users, users); }
  store.set(KEYS.last, u.name);
  return u;
}

/** Save the signed-in user. */
export const saveUser = () => state.user && store.set(userKey(state.user.name), state.user);

/**
 * Give older saves a server, and make the tracker follow the user's server.
 * Versions before servers existed always used Asia time, so today's ticks are kept.
 */
export function ensureServer(u) {
  if (!isServer(u.server)) {
    if (u.day === dayKey(Date.now(), "asia")) u.day = dayKey(Date.now(), activeServer);
    u.server = activeServer;
  }
  useServer(u.server);
}

/** Carry ticks and hidden flags over when a neighbour or an Omnidex entry is renamed in data/. */
export function migrateNames(u) {
  for (const [from, to] of Object.entries(RENAMED_NEIGHBOURS)) {
    if (u.nb[from]) { u.nb[to] = true; delete u.nb[from]; }
    if (u.hidden["nb:" + from]) { u.hidden["nb:" + to] = true; delete u.hidden["nb:" + from]; }
  }
  for (const [tab, renames] of Object.entries(OMNIDEX_RENAMED)) {
    const have = haveOf(u, tab);
    for (const [from, to] of Object.entries(renames)) if (have[from]) { have[to] = true; delete have[from]; }
  }
}

/** If the game day has changed since the last save, log the old day and clear the daily ticks. */
export function rollDay(u) {
  const today = dayKey();
  if (u.day === today) return false;
  if (u.day) {
    const t = totals(u, u.day);
    u.history[u.day] = { done: t.done, total: t.total };
  }
  const days = Object.keys(u.history).sort();
  while (days.length > 90) delete u.history[days.shift()];
  u.day = today; u.done = {}; u.nb = {}; u.customDone = {}; u.skip = {};
  return true;
}

/** Remember that a one-time tip has been dismissed. */
export const markSeen = (u, tip) => { (u.seen ||= {})[tip] = true; };

// ---------- Daily tasks ----------
/** Seasonal tasks (with `until`) drop off the list after their last day. */
export const isActive = (task, day) => !task.until || day <= task.until;
const visibleTasks = (u, day = u.day) => TASKS.flatMap((g) => g.items).filter((t) => isActive(t, day) && !u.hidden[t.id]);

// "Not today": a skipped task drops out of today's total, so it can't break the streak. Cleared at the reset.
export const customKey = (id) => "custom:" + id;
export const isSkipped = (u, key) => !!u.skip?.[key];
export function setSkip(u, key, on) {
  if (!u.skip || typeof u.skip !== "object") u.skip = {};
  if (on) u.skip[key] = true; else delete u.skip[key];
}

/** How much of a day's list is done, leaving out hidden and skipped tasks. */
export function totals(u, day = u.day) {
  const tasks = visibleTasks(u, day).filter((t) => !isSkipped(u, t.id));
  const neighbours = NEIGHBOURS.filter((n) => !u.hidden["nb:" + n] && !isSkipped(u, "nb:" + n));
  const custom = u.custom.filter((c) => !isSkipped(u, customKey(c.id)));
  return {
    total: tasks.length + neighbours.length + custom.length,
    done: tasks.filter((t) => u.done[t.id]).length
      + neighbours.filter((n) => u.nb[n]).length
      + custom.filter((c) => u.customDone[c.id]).length,
  };
}

/** Days in a row with the whole list done, counting today once it's finished. */
export function streak(u) {
  const full = (day) => {
    const t = day === u.day ? totals(u) : u.history[day];
    return t && t.total > 0 && t.done >= t.total;
  };
  let day = full(u.day) ? u.day : prevDay(u.day), n = 0;
  while (full(day)) { n++; day = prevDay(day); }
  return n;
}

/** Whether any day's whole list has been finished, today included. */
export const finishedADay = (u) => streak(u) > 0
  || Object.values(u.history).some((t) => t && t.total > 0 && t.done >= t.total);

// ---------- Omnidex ----------
/** The ticked names in one Omnidex category. Creatures live in u.dex (older saves), the rest in u.omni[tab]. */
export function haveOf(u, tab) {
  if (!u.omni || typeof u.omni !== "object") u.omni = {};
  if (tab === "creatures") return u.dex;
  if (!u.omni[tab] || typeof u.omni[tab] !== "object") u.omni[tab] = {};
  return u.omni[tab];
}
export function setHave(u, tab, name, on) {
  const have = haveOf(u, tab);
  if (on) have[name] = true; else delete have[name];
}
