// The reset panel: the countdown to the daily reset, and the server picker. The picker is a styled
// listbox, since a native <select> menu can't be styled.
import { $, el, checkIcon } from "./dom.js";
import { state, render, addRenderer } from "./state.js";
import { HOUR, SERVERS, SERVER_IDS, activeServer, isServer, useServer, dayKey, nextReset, utcLabel, localReset } from "./time.js";
import { rollDay, saveUser } from "./user.js";
import { sunrise } from "./fun.js";
import { toast, addMenu, closeMenus, showMenu, hideMenu, isMenuOpen } from "./ui.js";

// ---------- Countdown and day rollover (every second) ----------
const pad = (n) => String(n).padStart(2, "0");

export function tick() {
  const ms = Math.max(0, nextReset() - Date.now());
  syncServer();
  const info = `Resets at 06:00 server time, ${localReset(activeServer)} your time`;
  if ($("#reset-local").textContent !== info) {
    $("#reset-local").textContent = info;
    $("#reset").title = `Daily tasks reset every day at 06:00 ${SERVERS[activeServer].label} server time (${localReset(activeServer)} your time)`;
  }
  $("#countdown").textContent = `${pad(Math.floor(ms / HOUR))}:${pad(Math.floor((ms % HOUR) / 60e3))}:${pad(Math.floor((ms % 60e3) / 1e3))}`;
  if (state.user && rollDay(state.user)) { saveUser(); render(); toast("A new day: your list has been reset"); sunrise(); }
}

// ---------- Server picker ----------
let active = 0; // the highlighted option, moved by the arrow keys and the pointer

function syncServer() {
  const s = SERVERS[activeServer];
  if ($("#server-name").textContent !== s.label) $("#server-name").textContent = s.label;
  $("#server-btn").setAttribute("aria-label", `Server: ${s.label}, ${utcLabel(s)}. Change server`);
}

function drawMenu() {
  $("#server-list").replaceChildren(...SERVER_IDS.map((id, i) => {
    const s = SERVERS[id], on = id === activeServer;
    return el("li", {
      role: "option", id: "server-opt-" + id, "aria-selected": on, class: "menu-opt",
      onclick: () => chooseServer(id),
      onpointermove: () => { if (active !== i) { active = i; highlight(); } },
    }, el("span", { class: "menu-check", "aria-hidden": "true" }, on && checkIcon()),
       el("span", { class: "menu-text" },
         el("span", { class: "menu-name" }, s.label),
         el("span", { class: "menu-sub" }, `Resets ${localReset(id)} your time`)),
       el("span", { class: "menu-utc" }, utcLabel(s)));
  }));
  highlight();
}

function highlight() {
  const menu = $("#server-list");
  [...menu.children].forEach((li, i) => li.classList.toggle("active", i === active));
  menu.setAttribute("aria-activedescendant", "server-opt-" + SERVER_IDS[active]);
}

/** The menu floats under the server button (it lives outside the header, so it isn't clipped). */
function placeMenu() {
  const r = $("#server-btn").getBoundingClientRect(), menu = $("#server-list");
  const w = Math.min(300, window.innerWidth - 16);
  menu.style.width = w + "px";
  menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + "px";
  menu.style.top = r.bottom + 6 + "px";
}

function openMenu() {
  closeMenus(closeServerMenu);
  active = SERVER_IDS.indexOf(activeServer);
  drawMenu();
  showMenu($("#server-list"));
  placeMenu();
  $("#server-btn").setAttribute("aria-expanded", "true");
  $("#server-list").focus();
}

export function closeServerMenu(refocus = true) {
  if (!hideMenu($("#server-list"))) return;
  $("#server-btn").setAttribute("aria-expanded", "false");
  if (refocus) $("#server-btn").focus();
}

/** Follow another server's clock without losing today's ticks. */
function setServer(id) {
  if (!isServer(id)) return;
  useServer(id);
  if (state.user) { state.user.server = id; state.user.day = dayKey(); saveUser(); render(); }
  tick();
}

function chooseServer(id) {
  closeServerMenu();
  if (id === activeServer) return;
  setServer(id);
  toast(`Using ${SERVERS[id].label} server time`);
}

export function initClock() {
  const btn = $("#server-btn"), menu = $("#server-list");
  btn.addEventListener("click", () => (isMenuOpen(menu) ? closeServerMenu() : openMenu()));
  btn.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); openMenu(); }
  });
  menu.addEventListener("keydown", (e) => {
    const n = SERVER_IDS.length;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); chooseServer(SERVER_IDS[active]); return; }
    if (e.key === "Escape") { e.preventDefault(); closeServerMenu(); return; }
    if (e.key === "Tab") { closeServerMenu(false); return; }
    const next = { ArrowDown: (active + 1) % n, ArrowUp: (active - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (next == null) return;
    e.preventDefault();
    active = next;
    highlight();
  });
  document.addEventListener("pointerdown", (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) closeServerMenu(false);
  });
  window.addEventListener("resize", () => closeServerMenu(false));
  window.addEventListener("scroll", () => { if (!menu.hidden) placeMenu(); }, { passive: true });
  addMenu(closeServerMenu);
  addRenderer(syncServer);

  tick();
  setInterval(tick, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
}
