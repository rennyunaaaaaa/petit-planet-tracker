// Every segmented switch (Daily / Omnidex, the Omnidex filter, theme and motion) gets one "thumb"
// that slides to whichever option is chosen. It follows aria-pressed / aria-selected, so the code
// that changes a switch never has to know about it.
// The thumb can also be dragged like a slider: let go and it snaps to the nearest option (a dead
// heat keeps the one you started on), which is then chosen by clicking it as a tap would.
import { $$, el } from "./dom.js";

function addThumb(group) {
  const thumb = el("span", { class: "seg-thumb", "aria-hidden": "true" });
  const selected = () => group.querySelector('[aria-pressed="true"], [aria-selected="true"]');
  group.prepend(thumb);
  group.classList.add("has-thumb");
  let last = "";
  const place = (animate) => {
    const on = selected();
    if (!on || !group.offsetWidth) return; // nothing chosen yet, or not on screen
    if (!group.classList.contains("seg-ready")) animate = false; // the first placement never slides
    const box = `${on.offsetLeft},${on.offsetTop},${on.offsetWidth},${on.offsetHeight}`;
    if (box === last) return;
    last = box;
    if (!animate) group.classList.remove("seg-ready"); // jump there without sliding
    thumb.style.width = on.offsetWidth + "px";
    thumb.style.height = on.offsetHeight + "px";
    thumb.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
    if (!animate) { void thumb.offsetWidth; group.classList.add("seg-ready"); }
  };
  new MutationObserver(() => place(true)).observe(group, { subtree: true, attributes: true, attributeFilter: ["aria-pressed", "aria-selected"] });
  new ResizeObserver(() => place(false)).observe(group);
  place(false);
  dragThumb(group, thumb, selected, () => { last = ""; place(true); });
}

const DRAG_START = 5; // px of movement before a press on the chosen option becomes a drag

function dragThumb(group, thumb, selected, settle) {
  let drag = null, swallowClick = false;
  const options = () => [...group.children].filter((n) => n.matches("button"));
  // Stacked options (the sidebar's Daily / Omnidex) slide up and down; the rest side to side.
  const vertical = () => { const [a, b] = options(); return !!b && b.offsetTop > a.offsetTop + a.offsetHeight / 2; };
  const start = (n, v) => (v ? n.offsetTop : n.offsetLeft);
  const size = (n, v) => (v ? n.offsetHeight : n.offsetWidth);

  group.addEventListener("pointerdown", (e) => {
    const from = selected();
    if (e.button !== 0 || !from || !from.contains(e.target)) return; // only the chosen option can be grabbed
    const v = vertical();
    drag = { from, v, id: e.pointerId, x: e.clientX, y: e.clientY, at: start(from, v), moving: false };
  });
  group.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const delta = drag.v ? e.clientY - drag.y : e.clientX - drag.x;
    if (!drag.moving) {
      if (Math.abs(delta) < DRAG_START) return;
      drag.moving = true;
      group.setPointerCapture(e.pointerId);
      group.classList.add("dragging");
    }
    const all = options(), first = all[0], end = all[all.length - 1];
    const lo = start(first, drag.v), hi = start(end, drag.v) + size(end, drag.v) - size(drag.from, drag.v);
    drag.pos = Math.min(hi, Math.max(lo, drag.at + delta));
    const other = drag.v ? drag.from.offsetLeft : drag.from.offsetTop;
    thumb.style.transform = drag.v ? `translate(${other}px, ${drag.pos}px)` : `translate(${drag.pos}px, ${other}px)`;
  });
  const finish = (e, cancelled) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { from, v, moving, pos } = drag;
    drag = null;
    if (!moving) return; // a plain tap: the click does the rest
    group.classList.remove("dragging");
    const centre = pos + size(from, v) / 2;
    const dist = (n) => Math.abs(start(n, v) + size(n, v) / 2 - centre);
    let best = from;
    if (!cancelled) for (const n of options()) if (dist(n) < dist(best) - 0.5) best = n;
    if (best === from) settle(); // slide back home
    else best.click();
    swallowClick = true; // the browser's own click that ends a drag isn't a tap
    setTimeout(() => { swallowClick = false; });
  };
  group.addEventListener("pointerup", (e) => finish(e, false));
  group.addEventListener("pointercancel", (e) => finish(e, true));
  group.addEventListener("click", (e) => { if (swallowClick) { e.stopPropagation(); e.preventDefault(); } }, true);
}

export const initSwitches = () => $$(".tabs, .segmented").forEach(addThumb);
