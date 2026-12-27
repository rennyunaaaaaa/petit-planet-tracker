// What the page is showing right now, and render(), which redraws the tracker from it.
import { OMNIDEX } from "../data/omnidex.js";
import { store, KEYS } from "./store.js";
import { keepFocus } from "./ui.js";

const savedTab = store.get(KEYS.dexTab);

export const state = {
  user: null,     // the signed-in user's saved progress (see user.js), or null on the welcome screen
  edit: false,    // "Edit list" mode on the daily list
  hideDone: store.get(KEYS.hideDone) === true,
  view: store.get(KEYS.view) === "dex" ? "dex" : "daily",
  dexTab: OMNIDEX.some((c) => c.id === savedTab) ? savedTab : OMNIDEX[0].id,
  dexFilter: "all", // "all", "missing", "have" or "now" (creatures out in the planet's conditions, still missing)
  nowAway: false,   // Out now stood in for by Missing while another category is open, to come back on Creatures
  dexQuery: "",
  dexRarity: "any", // "any", or one tier ("Gold", "Purple", "Blue", "Common") for creatures and plants
  scan: null,     // the latest screenshot scan: { tab, status, error?, result? } (see scan.js)
  scanning: false,
};

// Each part of the tracker registers how to draw itself; render() redraws them all after a change.
const renderers = [];
export const addRenderer = (draw) => renderers.push(draw);
export const render = () => keepFocus(() => renderers.forEach((draw) => draw()));
/** Redraw everything but one part, for a change that part has already drawn by hand. */
export const renderExcept = (skip) => keepFocus(() => renderers.forEach((draw) => draw !== skip && draw()));
