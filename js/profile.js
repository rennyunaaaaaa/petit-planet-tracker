// The profile button (top right) and its menu: change picture, back up or move, add to Home Screen, switch user.
import { $, $$ } from "./dom.js";
import { state, addRenderer } from "./state.js";
import { store, KEYS } from "./store.js";
import { addMenu, closeMenus, showMenu, hideMenu, isMenuOpen } from "./ui.js";
import { paintAvatar, openAvatar } from "./avatar.js";
import { openBackup } from "./transfer.js";
import { openInstall } from "./install.js";
import { showGate } from "./nav.js";
import { streakText } from "./daily.js";

const items = () => $$("#profile-menu .menu-item").filter((b) => !b.hidden);

/** The menu drops down under the button, kept inside the screen. */
function placeMenu() {
  const r = $("#profile-btn").getBoundingClientRect(), menu = $("#profile-menu");
  const w = Math.min(280, window.innerWidth - 16);
  menu.style.width = w + "px";
  menu.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + "px";
  menu.style.top = r.bottom + 6 + "px";
}

function openMenu(focusLast = false) {
  const u = state.user;
  if (!u) return;
  closeMenus(closeProfileMenu);
  $("#menu-name").textContent = u.name;
  paintAvatar($("#menu-avatar"), u);
  showMenu($("#profile-menu"), $("#profile-scrim")); // the scrim dims the page behind
  placeMenu();
  document.body.classList.add("profile-open");
  $("#profile-btn").setAttribute("aria-expanded", "true");
  const list = items();
  (focusLast ? list[list.length - 1] : list[0]).focus();
}

export function closeProfileMenu(refocus = true) {
  const done = () => document.body.classList.remove("profile-open");
  if (!hideMenu($("#profile-menu"), [$("#profile-scrim")], done)) return;
  $("#profile-btn").setAttribute("aria-expanded", "false");
  if (refocus) $("#profile-btn").focus();
}

function choose(action) {
  closeProfileMenu(action !== "switch");
  if (action === "picture") openAvatar();
  else if (action === "backup") openBackup();
  else if (action === "install") openInstall();
  else if (action === "switch") { store.set(KEYS.last, null); showGate(); }
}

function drawProfile() {
  const u = state.user;
  $("#who").textContent = u.name;
  $("#profile-btn").setAttribute("aria-label", `${u.name}: profile menu`);
  paintAvatar($("#avatar"), u);
  $("#menu-streak").textContent = streakText(u);
}

export function initProfile() {
  const btn = $("#profile-btn"), menu = $("#profile-menu");
  btn.addEventListener("click", () => (isMenuOpen(menu) ? closeProfileMenu() : openMenu()));
  btn.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); openMenu(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); openMenu(true); }
  });
  for (const item of items()) item.addEventListener("click", () => choose(item.dataset.act));
  menu.addEventListener("keydown", (e) => {
    const list = items(), i = list.indexOf(document.activeElement), n = list.length;
    if (e.key === "Escape") { e.preventDefault(); closeProfileMenu(); return; }
    if (e.key === "Tab") { closeProfileMenu(false); return; }
    const next = { ArrowDown: (i + 1) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (next == null) return;
    e.preventDefault();
    list[next].focus();
  });
  // The item under the pointer takes focus, so mouse and keyboard highlight the same way.
  menu.addEventListener("pointermove", (e) => {
    const item = e.target.closest(".menu-item");
    if (item && document.activeElement !== item) item.focus({ preventScroll: true });
  });
  document.addEventListener("pointerdown", (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) closeProfileMenu(false);
  });
  window.addEventListener("resize", () => closeProfileMenu(false));
  window.addEventListener("scroll", () => { if (!menu.hidden) placeMenu(); }, { passive: true });
  addMenu(closeProfileMenu);
  addRenderer(drawProfile);
}
