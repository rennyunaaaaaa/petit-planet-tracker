// Everything is saved in localStorage under "pptracker:" keys. If storage is blocked (some private
// browsing modes), values are kept in memory for this visit instead.

const PREFIX = "pptracker:";
const memory = {};

/** Keys shared by everyone on this device. Each user's progress is under userKey(name). */
export const KEYS = {
  users: PREFIX + "users",     // usernames used on this device
  last: PREFIX + "last",       // the username to open with next time
  server: PREFIX + "server",   // the server last used (each user also keeps their own)
  prefs: PREFIX + "prefs",     // display settings; index.html reads this too, before the page paints
  hideDone: PREFIX + "hideDone",
  view: PREFIX + "view",       // "daily" or "dex"
  dexTab: PREFIX + "dexTab",   // the Omnidex category last open
  dexOpen: PREFIX + "dexOpen", // which Omnidex sections are expanded
  dexSort: PREFIX + "dexSort", // "rarity" to list the rarest creatures and flowers first in each group
};

/** Usernames ignore case and extra spaces: "Echo " and "echo" are the same person. */
export const normalise = (name) => name.trim().replace(/\s+/g, " ").toLowerCase();
export const userKey = (name) => PREFIX + "user:" + normalise(name);
export const avatarKey = (name) => PREFIX + "avatar:" + normalise(name);

export const store = {
  get(key) {
    try {
      const v = localStorage.getItem(key);
      return v == null ? null : JSON.parse(v);
    } catch {
      return memory[key] ?? null;
    }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { memory[key] = value; }
  },
};
