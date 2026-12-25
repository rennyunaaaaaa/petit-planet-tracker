// Interface pieces shared by every part of the page: toasts, dialogs, floating menus,
// keeping keyboard focus across a redraw, and "3/10" counts.
import { $, $$, el, later } from "./dom.js";

// Closing animations: these match the CSS.
const DIALOG_OUT = 180;
const MENU_OUT = 150;

// ---------- Toasts ----------
let toastTimer = 0;
/** A short message at the bottom of the screen, optionally with one button: toast(msg, { label, fn }). */
export function toast(msg, action) {
  const t = $("#toast");
  const hide = () => t.classList.remove("show", "has-action");
  const button = action && el("button", {
    class: "toast-btn", type: "button",
    onclick: () => { clearTimeout(toastTimer); hide(); action.fn(); },
  }, action.label);
  t.replaceChildren(...[el("span", {}, msg), button].filter(Boolean));
  t.classList.toggle("has-action", !!action);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, action ? 6000 : 2200);
}
/** For changes that make something vanish from view, so a mis-tap is easy to take back. */
export const undoToast = (msg, fn) => toast(msg, { label: "Undo", fn });

// ---------- Dialogs ----------
export function openDialog(d) {
  clearTimeout(d._closing);
  d.classList.remove("closing");
  if (!d.open) d.showModal();
}
/** Fade the dialog out, then really close it. */
export function closeDialog(d) {
  if (!d.open || d.classList.contains("closing")) return;
  d.classList.add("closing");
  d._closing = later(DIALOG_OUT, () => { d.classList.remove("closing"); d.close(); });
}
/** True while a dialog is open and not on its way out. */
export const isShowing = (d) => d.open && !d.classList.contains("closing");
/** Esc and each dialog's Close button fade the dialog out instead of closing it at once.
    Every dialog also gets an × that stays at the top while a long one scrolls. It comes last in
    the markup, so keyboard focus still starts on the dialog's own content. Dialogs marked
    data-light-dismiss also close on a tap outside them; the rest hold typing or a crop in progress. */
export function wireDialogs() {
  const outside = (d, e) => {
    const r = d.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const d of $$("dialog")) {
    d.addEventListener("cancel", (e) => { e.preventDefault(); closeDialog(d); });
    const form = d.querySelector('form[method="dialog"]');
    form?.addEventListener("submit", (e) => { e.preventDefault(); closeDialog(d); });
    form?.append(el("button", { class: "dialog-x", type: "submit", value: "close", title: "Close", "aria-label": "Close" }, "×"));
    if (d.hasAttribute("data-light-dismiss")) {
      // Both the press and the release must land outside, so a drag that ends off the dialog doesn't close it.
      let downOutside = false;
      d.addEventListener("pointerdown", (e) => { downOutside = e.target === d && outside(d, e); });
      d.addEventListener("click", (e) => { if (downOutside && e.target === d && outside(d, e)) closeDialog(d); downOutside = false; });
    }
  }
}

// ---------- Floating menus (one open at a time) ----------
const menuClosers = [];
/** Register a menu's close(refocus) function, so opening another menu or dialog can close it. */
export const addMenu = (close) => menuClosers.push(close);
/** Close every open menu except `keep`, leaving focus where it is. */
export const closeMenus = (keep) => menuClosers.forEach((close) => close !== keep && close(false));

export const isMenuOpen = (menu) => !menu.hidden && !menu.classList.contains("closing");
/** Show a menu and anything that goes with it (like a scrim), cancelling a close still fading out. */
export function showMenu(menu, ...extras) {
  clearTimeout(menu._closing);
  for (const n of [menu, ...extras]) { n.classList.remove("closing"); n.hidden = false; }
}
/** Fade a menu (and its extras) out, then hide them. Returns false if it was already closed. */
export function hideMenu(menu, extras = [], done) {
  if (!isMenuOpen(menu)) return false;
  const nodes = [menu, ...extras];
  nodes.forEach((n) => n.classList.add("closing"));
  menu._closing = later(MENU_OUT, () => {
    nodes.forEach((n) => { n.hidden = true; n.classList.remove("closing"); });
    done?.();
  });
  return true;
}

// ---------- Keeping focus across a redraw ----------
// Lists are rebuilt after every change. Items carry data-fk="kind:id" so the one with keyboard focus
// can be found again afterwards; if it's gone (filtered out or hidden), focus moves to whichever
// item of the same kind took its place.
function captureFocus() {
  const node = document.activeElement?.closest?.("[data-fk]");
  if (!node) return null;
  const kind = node.dataset.fk.split(":")[0];
  return { key: node.dataset.fk, kind, index: $$(`[data-fk^="${kind}:"]`).indexOf(node) };
}
function restoreFocus(f) {
  if (!f) return;
  let node = document.querySelector(`[data-fk="${CSS.escape(f.key)}"]`);
  if (!node || !node.offsetParent) {
    const peers = $$(`[data-fk^="${f.kind}:"]`).filter((x) => x.offsetParent || x.closest(".task")?.offsetParent);
    node = peers[Math.min(f.index, peers.length - 1)];
  }
  if (node && document.activeElement !== node) node.focus({ preventScroll: true });
}
/** Run a redraw without losing the keyboard user's place. */
export function keepFocus(redraw) {
  const f = captureFocus();
  redraw();
  restoreFocus(f);
}

// ---------- Counts ----------
export const countEl = (done, total) => el("span", {
  class: "count" + (total && done >= total ? " complete" : ""), title: `${done} of ${total} done`,
}, `${done}/${total}`);
export function setCount(node, done, total) {
  node.textContent = `${done}/${total}`;
  node.classList.toggle("complete", total > 0 && done >= total);
  node.title = `${done} of ${total} done`;
}
