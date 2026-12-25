// Small helpers for building and finding elements, shared by every part of the page.

export const $ = (selector) => document.querySelector(selector);
export const $$ = (selector) => [...document.querySelectorAll(selector)];

/**
 * Make an element: el("button", { class: "chip", onclick: fn, "aria-pressed": true }, "Label", child).
 * Props starting with "on" add listeners; ARIA states true/false are written as the words "true" and
 * "false" (CSS and screen readers look for them); other true props become bare attributes.
 * Children can be text, elements or (nested) arrays of them; null and false are skipped.
 */
export function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (k === "dataset") Object.assign(node.dataset, v);
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (k.startsWith("aria-") && typeof v === "boolean") node.setAttribute(k, String(v));
    else if (v !== false && v != null) node.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) node.append(kid);
  return node;
}

function icon(viewBox, markup, cls) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("aria-hidden", "true");
  if (cls) svg.setAttribute("class", cls);
  svg.innerHTML = markup;
  return svg;
}
export const checkIcon = () => icon("0 0 24 24",
  '<path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>');
export const moonIcon = () => icon("0 0 24 24",
  '<path d="M20.5 13.4A8.5 8.5 0 1 1 10.6 3.5a6.6 6.6 0 0 0 9.9 9.9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>');
export const infoIcon = () => icon("0 0 24 24",
  '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v5.5M12 7.6v.1" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>');
export const chevronIcon = () => icon("0 0 16 16",
  '<path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>', "fold-chevron");

const PALETTE = ["#f2a3b4", "#79c7a6", "#f3b562", "#8fb4f0", "#b79be8", "#f08f6f", "#6fc0d0", "#e6c35c", "#9ccf7a", "#e89cc9"];
/** The same friendly colour for a name every time (neighbour faces, default profile pictures). */
export function colourFor(name) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** True when the Motion setting (or the device, on Auto) asks for less motion. */
export const reduceMotion = () => document.documentElement.dataset.motion === "reduce";

/** Run fn after `ms`, or straight away when motion is reduced. Returns the timer id. */
export const later = (ms, fn) => (reduceMotion() ? (fn(), 0) : setTimeout(fn, ms));
