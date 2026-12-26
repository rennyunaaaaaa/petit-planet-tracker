// Moving around the page: the welcome screen and the tracker, and the Daily / Omnidex switch.
import { $, $$, el, reduceMotion } from "./dom.js";
import { state, render, addRenderer } from "./state.js";
import { store, KEYS, userKey } from "./store.js";
import { loadUser, saveUser } from "./user.js";
import { tick } from "./clock.js";
import { remindBackup, decodeCode, applyCode, BAD_CODE } from "./transfer.js";
import { toast } from "./ui.js";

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
  $("#gate-code-box").value = "";
  showGateCode(false);
  swapScreens([$("#gate")], [$("#tracker"), $("#profile-btn")], () => $("#username").focus({ preventScroll: true }));
}

/** Sign in as a username (at least 2 characters) and show their tracker.
    `data` is a decoded transfer code to put in place of that username's progress. */
export function enter(name, data = null) {
  if (!name || name.trim().length < 2) return;
  state.user = loadUser(name);
  saveUser();
  if (data) {
    const pictureSaved = applyCode(data);
    setTimeout(() => toast(pictureSaved ? "Progress imported" : "Progress imported, but there was no room left for the profile picture"), 450);
  }
  state.edit = false;
  state.scan = null;
  render();
  tick(); // show this user's server and countdown straight away
  swapScreens([$("#tracker"), $("#profile-btn")], [$("#gate")]);
  setTimeout(remindBackup, 2500);
}

// ---------- A code on the welcome screen ----------
// So someone moving devices (an iPhone's Home Screen app starts empty) can paste their code straight away.
function showGateCode(open) {
  $("#gate-code").hidden = !open;
  $("#gate-code-btn").setAttribute("aria-expanded", open);
  gateError("");
  cancelGateImport();
}
function gateError(msg) {
  $("#gate-code-error").textContent = msg;
  $("#gate-code-error").hidden = !msg;
}
let gatePending = null; // [name, data] waiting for "Replace progress"
function cancelGateImport() {
  gatePending = null;
  $("#gate-code-confirm").hidden = true;
  $("#gate-code-row").hidden = false;
}
async function gateImport() {
  gateError("");
  cancelGateImport();
  let data;
  try { data = await decodeCode($("#gate-code-box").value); } catch { return gateError(BAD_CODE); }
  const field = $("#username"), typed = field.value.trim();
  if (typed && !field.checkValidity()) return gateError("Usernames are 2–24 letters, numbers, spaces, _ - or .");
  const name = typed || (typeof data.user.name === "string" ? data.user.name.trim() : "");
  if (name.length < 2) { field.focus(); return gateError("Type a username above first."); }
  if (!store.get(userKey(name))) return enter(name, data);
  // That username already has progress here: ask before replacing it.
  gatePending = [name, data];
  $("#gate-code-confirm-text").replaceChildren("This device already has progress for ", el("strong", {}, name),
    ". Importing replaces it with the progress in the code. This can't be undone.");
  $("#gate-code-row").hidden = true;
  $("#gate-code-confirm").hidden = false;
  $("#gate-code-replace").focus();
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
  $("#gate-code-btn").addEventListener("click", () => {
    const open = $("#gate-code").hidden;
    showGateCode(open);
    if (open) $("#gate-code-box").focus();
  });
  $("#gate-code-go").addEventListener("click", gateImport);
  $("#gate-code-replace").addEventListener("click", () => { const p = gatePending; cancelGateImport(); if (p) enter(...p); });
  $("#gate-code-cancel").addEventListener("click", () => { cancelGateImport(); $("#gate-code-go").focus(); });
  $("#gate-code-box").addEventListener("input", () => { if (gatePending) cancelGateImport(); });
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
