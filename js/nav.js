// Moving around the page: the welcome screen and the tracker, and the Daily / Omnidex switch.
import { $, $$, el, reduceMotion } from "./dom.js";
import { state, render, addRenderer } from "./state.js";
import { store, KEYS } from "./store.js";
import { loadUser, saveUser } from "./user.js";
import { tick } from "./clock.js";
import { remindBackup } from "./transfer.js";

// Fade-out times (they match the CSS).
const SCREEN_OUT = 200;
const VIEW_OUT = 160;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Glide back to the top of the page; resolves once there (or after a short wait). */
const scrollToTop = () => new Promise((done) => {
  if (window.scrollY < 2 || reduceMotion()) { window.scrollTo(0, 0); return done(); }
  const finish = () => { window.removeEventListener("scrollend", finish); clearTimeout(timer); done(); };
  const timer = setTimeout(finish, 450);
  window.addEventListener("scrollend", finish);
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// ---------- Welcome screen ↔ tracker ----------
// One fades out while the page scrolls up, then the other fades in.
let screenSwap = 0;
async function swapScreens(show, hide, after) {
  const id = ++screenSwap;
  const leaving = hide.filter((n) => !n.hidden);
  for (const n of [...show, ...hide]) n.classList.remove("view-in", "view-out");
  if (leaving.length && !reduceMotion()) {
    leaving.forEach((n) => n.classList.add("view-out"));
    await Promise.all([wait(SCREEN_OUT), scrollToTop()]);
    if (id !== screenSwap) return; // a newer switch took over
  } else window.scrollTo(0, 0);
  hide.forEach((n) => { n.hidden = true; n.classList.remove("view-out"); });
  show.forEach((n) => { n.hidden = false; if (!reduceMotion()) n.classList.add("view-in"); });
  after?.();
  setTimeout(() => { if (id === screenSwap) show.forEach((n) => n.classList.remove("view-in")); }, 400);
}

/** The welcome screen, with a button for each username used on this device. */
export function showGate() {
  state.user = null;
  $("#known-users").replaceChildren(...(store.get(KEYS.users) || []).map((name) =>
    el("button", { class: "chip", type: "button", onclick: () => enter(name) }, name)));
  $("#username").value = "";
  swapScreens([$("#gate")], [$("#tracker"), $("#profile-btn")], () => $("#username").focus({ preventScroll: true }));
}

/** Sign in as a username (at least 2 characters) and show their tracker. */
export function enter(name) {
  if (!name || name.trim().length < 2) return;
  state.user = loadUser(name);
  saveUser();
  state.edit = false;
  state.scan = null;
  render();
  tick(); // show this user's server and countdown straight away
  swapScreens([$("#tracker"), $("#profile-btn")], [$("#gate")]);
  setTimeout(remindBackup, 2500);
}

// ---------- Daily ↔ Omnidex ----------
// The content fades out, the page jumps back to the top, then the other view fades in.
let viewSwap = 0;
async function switchView(view) {
  if (view === state.view) return;
  const id = ++viewSwap, content = $(".content");
  state.view = view;
  state.edit = false; // editing is for the daily list; coming back finds it in normal use
  store.set(KEYS.view, view);
  for (const b of $$(".tab")) b.setAttribute("aria-selected", b.dataset.view === view); // the switch slides over now
  content.classList.remove("view-in");
  if (!reduceMotion()) {
    content.classList.add("view-out");
    await wait(VIEW_OUT);
    if (id !== viewSwap) return;
    window.scrollTo({ top: 0, behavior: "instant" }); // the content is out of sight by now, so jump rather than glide
  } else window.scrollTo(0, 0);
  content.classList.remove("view-out");
  render();
  if (!reduceMotion()) {
    content.classList.add("view-in");
    setTimeout(() => { if (id === viewSwap) content.classList.remove("view-in"); }, 400);
  }
}

function drawViews() {
  for (const b of $$(".tab")) {
    const on = b.dataset.view === state.view;
    b.setAttribute("aria-selected", on);
    b.tabIndex = on ? 0 : -1;
  }
  $("#view-daily").hidden = state.view !== "daily";
  $("#view-dex").hidden = state.view !== "dex";
  $("#tracker").classList.toggle("on-dex", state.view === "dex"); // phones shrink the progress card on the Omnidex
}

export function initNav() {
  $("#gate-form").addEventListener("submit", (e) => { e.preventDefault(); enter($("#username").value); });
  for (const b of $$(".tab")) b.addEventListener("click", () => switchView(b.dataset.view));
  $(".tabs").addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const view = state.view === "daily" ? "dex" : "daily";
    $(`.tab[data-view="${view}"]`).focus();
    switchView(view);
  });
  addRenderer(drawViews);
}
