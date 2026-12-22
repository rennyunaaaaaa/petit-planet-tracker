// Every segmented switch (Daily / Omnidex, the Omnidex filter, theme and motion) gets one "thumb"
// that slides to whichever option is chosen. It follows aria-pressed / aria-selected, so the code
// that changes a switch never has to know about it.
import { $$, el } from "./dom.js";

function addThumb(group) {
  const thumb = el("span", { class: "seg-thumb", "aria-hidden": "true" });
  group.prepend(thumb);
  group.classList.add("has-thumb");
  let last = "";
  const place = (animate) => {
    const on = group.querySelector('[aria-pressed="true"], [aria-selected="true"]');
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
}

export const initSwitches = () => $$(".tabs, .segmented").forEach(addThumb);
