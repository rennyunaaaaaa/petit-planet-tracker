// Display settings (theme and motion), saved per device. The small script in index.html applies them
// before the page paints; this keeps them in step with the dialog and with the device's own settings.
import { $, $$ } from "./dom.js";
import { store, KEYS } from "./store.js";
import { openDialog, closeMenus } from "./ui.js";

const darkMq = matchMedia("(prefers-color-scheme: dark)");
const motionMq = matchMedia("(prefers-reduced-motion: reduce)");
const CHOICES = { theme: ["system", "light", "dark"], motion: ["system", "reduce", "full"] }; // "system" is Auto
const SLIDE = 420; // how long a switch takes to slide (matches the CSS)

function getPrefs() {
  const p = store.get(KEYS.prefs) || {};
  return {
    theme: CHOICES.theme.includes(p.theme) ? p.theme : "system",
    motion: CHOICES.motion.includes(p.motion) ? p.motion : "system",
  };
}

/** Light up the chosen option in each switch of the dialog. */
function markPrefs(p = getPrefs()) {
  for (const group of $$("[data-pref]")) {
    for (const b of group.querySelectorAll("[data-val]")) b.setAttribute("aria-pressed", b.dataset.val === p[group.dataset.pref]);
  }
}

/** Set html[data-theme] and html[data-motion]; everything else (CSS, the sky) follows those. */
function applyPrefs() {
  const p = getPrefs(), root = document.documentElement;
  const theme = p.theme === "system" ? (darkMq.matches ? "dark" : "light") : p.theme;
  root.dataset.theme = theme;
  root.dataset.motion = p.motion === "system" ? (motionMq.matches ? "reduce" : "full") : p.motion;
  $('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0b1638" : "#1f3f8f");
  markPrefs(p);
}

let pending = 0;
function setPref(key, value) {
  store.set(KEYS.prefs, { ...getPrefs(), [key]: value });
  clearTimeout(pending);
  // Turning motion off: let the switch finish sliding first, then go still.
  const goingStill = key === "motion" && document.documentElement.dataset.motion === "full"
    && (value === "reduce" || (value === "system" && motionMq.matches));
  if (goingStill) { markPrefs(); pending = setTimeout(applyPrefs, SLIDE); } else applyPrefs();
}

function openDisplay() {
  closeMenus();
  applyPrefs();
  $("#settings-btn").setAttribute("aria-expanded", "true");
  openDialog($("#display-dlg"));
}

export function initPrefs() {
  darkMq.addEventListener("change", applyPrefs);
  motionMq.addEventListener("change", applyPrefs);
  for (const group of $$("[data-pref]")) {
    for (const b of group.querySelectorAll("[data-val]")) b.addEventListener("click", () => setPref(group.dataset.pref, b.dataset.val));
  }
  $("#settings-btn").addEventListener("click", openDisplay);
  $("#display-dlg").addEventListener("close", () => $("#settings-btn").setAttribute("aria-expanded", "false"));
  applyPrefs();
}
