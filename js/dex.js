// The Omnidex checklist: a tab per category, search, the All / Missing / Have filter, and long
// categories folded into sections (creature areas get their own colour).
import { OMNIDEX } from "../data/omnidex.js";
import { $, $$, el, checkIcon, chevronIcon } from "./dom.js";
import { state, render, addRenderer } from "./state.js";
import { store, KEYS } from "./store.js";
import { haveOf, setHave, saveUser } from "./user.js";
import { undoToast, countEl, setCount, keepFocus } from "./ui.js";
import { norm } from "./scanner.js";
import { hasRecipe, openDish } from "./dish.js";

/** Every name in each category, by category id. */
export const NAMES = Object.fromEntries(OMNIDEX.map((c) => [c.id, c.sections.flatMap((s) => s.groups.flatMap((g) => g.names))]));
/** The category being shown. */
export const currentCat = () => OMNIDEX.find((c) => c.id === state.dexTab);

const countIn = (names, have) => names.reduce((n, name) => n + (have[name] ? 1 : 0), 0);

function switchCategory(id, keepQuery = false) {
  if (id === state.dexTab) return;
  state.dexTab = id;
  state.scan = null;
  // A search in one category would make the next look empty, unless we came here from "Found in …".
  if (!keepQuery) { state.dexQuery = ""; $("#dex-search").value = ""; }
  store.set(KEYS.dexTab, id);
  render(); // the scan tip names the category too
}

// ---------- Folds ----------
const FOLDING = new Set(["creatures", "plants", "dishes", "furniture", "clothing"]);
const AREAS = {
  "Hexia": { cls: "area-hexia", badge: "Hexia only" },
  "Taffeh": { cls: "area-taffeh", badge: "Taffeh only" },
  "Hexia & Taffeh": { cls: "area-both", badge: "Both star systems" },
  "Season of Snowfall islet": { cls: "area-snow", badge: "Islet only" },
};
const groupKey = (s, g) => "g:" + (s.title || "") + "/" + g.group;
const openFolds = store.get(KEYS.dexOpen) || {}; // { category: { section or group key: open } }
const isOpen = (tab, key, fallback) => (openFolds[tab] && key in openFolds[tab] ? openFolds[tab][key] : fallback);
function setOpen(tab, key, open) {
  (openFolds[tab] ||= {})[key] = open;
  store.set(KEYS.dexOpen, openFolds);
}
function setAllOpen(open) {
  const cat = currentCat();
  for (const s of cat.sections) {
    if (s.title) setOpen(cat.id, "s:" + s.title, open);
    for (const g of s.groups) setOpen(cat.id, groupKey(s, g), open);
  }
  renderDex();
}

// Section headings stick to the top while you scroll their list; sub-headings stick just below them.
const stickyHeads = new ResizeObserver((entries) => {
  for (const e of entries) e.target.parentElement?.style.setProperty("--sec-h", e.target.offsetHeight + "px");
});

/** One heading and its contents: a <details> fold in long categories, a plain section otherwise. */
function dexBlock(cat, { key, main, title, count, body, fold, searching, area, note, openByDefault = false }) {
  const cls = (main ? "dex-section" : "dex-group") + (area ? " area " + area.cls : "");
  const head = el("div", { class: "dex-head" },
    el("div", { class: "dex-title-row" },
      el(main ? "h4" : "h5", { class: "dex-title" }, title),
      area && el("span", { class: "area-badge" }, area.badge)),
    note && el("p", { class: "dex-note" }, note));
  if (!fold) return el("section", { class: cls }, el("div", { class: "dex-head-row" }, head, countEl(...count)), body);

  const d = el("details", { class: cls + " fold", open: searching || isOpen(cat.id, key, openByDefault) });
  const summary = el("summary", { class: "dex-head-row" }, head, countEl(...count), chevronIcon());
  d.append(summary, el("div", { class: "fold-body" }, body));
  if (main) stickyHeads.observe(summary);
  d.addEventListener("toggle", () => { if (!state.dexQuery.trim()) setOpen(cat.id, key, d.open); });
  return d;
}

/** Tick or untick an item. With a filter on, the item vanishes straight away, so offer to take it back. */
function toggleHave(name, on) {
  const tab = state.dexTab;
  setHave(state.user, tab, name, !on); saveUser(); render();
  const gone = (state.dexFilter === "missing" && !on) || (state.dexFilter === "have" && on);
  if (gone) undoToast(`${on ? "Unticked" : "Ticked"} ${name}`, () => { setHave(state.user, tab, name, on); saveUser(); render(); });
}

const nameKids = (name, tag) => [name, tag && el("span", { class: "dex-tag" }, tag)];

function dexItem(name, have, tag) {
  const on = !!have[name];
  if (state.dexTab === "dishes" && hasRecipe(name)) return dishItem(name, on, tag);
  return el("button", {
    class: "dex-item" + (on ? " done" : ""), type: "button", "aria-pressed": on, "data-fk": "dex:" + name,
    onclick: () => toggleHave(name, on),
  }, el("span", { class: "check", "aria-hidden": "true" }, checkIcon()),
     el("span", { class: "dex-name" }, nameKids(name, tag)));
}

/** A dish row has two buttons: the box ticks it, the name opens its recipe. */
function dishItem(name, on, tag) {
  return el("div", { class: "dex-item dish" + (on ? " done" : "") },
    el("button", {
      class: "dish-tick", type: "button", "aria-pressed": on, "aria-label": name, "data-fk": "dex:" + name,
      onclick: () => toggleHave(name, on),
    }, el("span", { class: "check", "aria-hidden": "true" }, checkIcon())),
    el("button", {
      class: "dish-open", type: "button", "aria-haspopup": "dialog", "data-fk": "dish:" + name,
      onclick: () => openDish(name),
    }, el("span", { class: "dex-name" }, nameKids(name, tag), el("span", { class: "sr-only" }, ", recipe")),
       el("span", { class: "dish-go", "aria-hidden": "true" }, chevronIcon())));
}

// ---------- Drawing ----------
function drawCategoryTabs(u, cat) {
  $("#dex-tabs").replaceChildren(...OMNIDEX.map((c) => {
    const on = c.id === cat.id, all = NAMES[c.id];
    return el("button", {
      class: "subtab", type: "button", role: "tab", id: "dex-tab-" + c.id, "aria-selected": on, tabindex: on ? 0 : -1, "data-fk": "sub:" + c.id,
      onclick: () => switchCategory(c.id),
    }, el("span", { class: "subtab-label" }, c.label),
       el("span", { class: "subtab-count" }, `${countIn(all, haveOf(u, c.id))}/${all.length}`));
  }));
}

function emptyNote(cat, q) {
  return el("p", { class: "muted small dex-empty" },
    state.dexFilter === "missing" && !q ? `You've found every ${cat.noun[0]}.`
      : q ? `No ${cat.noun[1]} match “${state.dexQuery.trim()}”.` : `No ${cat.noun[1]} match.`);
}

/** Searching looks in the other categories too, so a name in the wrong tab isn't a dead end. */
function elsewhereLine(cat, q, shownAny) {
  const hits = OMNIDEX.filter((c) => c.id !== cat.id)
    .map((c) => ({ c, n: NAMES[c.id].filter((name) => norm(name).includes(q)).length }))
    .filter((x) => x.n);
  if (!hits.length) return null;
  return el("p", { class: "dex-elsewhere small" + (shownAny ? "" : " dex-empty") }, shownAny ? "Also in " : "Found in ",
    hits.map(({ c, n }, i) => [i ? ", " : "", el("button", {
      class: "link-btn", type: "button", "data-fk": "else:" + c.id,
      onclick: () => { switchCategory(c.id, true); $("#dex-search").focus({ preventScroll: true }); },
    }, `${c.label} (${n})`)]), ".");
}

function drawList(cat, have) {
  const q = norm(state.dexQuery);
  const keep = (name) => (state.dexFilter === "all" || (state.dexFilter === "have") === !!have[name])
    && (!q || norm(name).includes(q));
  const fold = FOLDING.has(cat.id), tags = cat.tags || {}, blocks = [];
  stickyHeads.disconnect();
  for (const s of cat.sections) {
    const groups = s.groups.flatMap((g) => {
      const names = g.names.filter(keep);
      return names.length ? [dexBlock(cat, {
        key: groupKey(s, g), main: !s.title, title: g.group, fold, searching: !!q,
        count: [countIn(g.names, have), g.names.length],
        body: el("div", { class: "dex-grid" }, names.map((name) => dexItem(name, have, tags[name]))),
      })] : [];
    });
    if (!groups.length) continue;
    if (!s.title) { blocks.push(...groups); continue; } // groups without a section heading stand on their own
    const all = s.groups.flatMap((g) => g.names);
    groups.forEach((g) => g.classList.add("dex-sub"));
    blocks.push(dexBlock(cat, {
      key: "s:" + s.title, main: true, title: s.title, fold, searching: !!q, area: AREAS[s.title], note: s.note,
      count: [countIn(all, have), all.length], body: groups, openByDefault: true,
    }));
  }
  const shownAny = blocks.length > 0;
  const elsewhere = q && elsewhereLine(cat, q, shownAny);
  $("#dex-bulk").hidden = !fold;
  $("#dex-groups").replaceChildren(...(shownAny ? [elsewhere, ...blocks] : [emptyNote(cat, q), elsewhere]).filter(Boolean));
}

function drawDex() {
  const u = state.user, cat = currentCat(), have = haveOf(u, cat.id), all = NAMES[cat.id];
  drawCategoryTabs(u, cat);
  $("#dex-title").textContent = cat.label;
  setCount($("#dex-count"), countIn(all, have), all.length);
  $("#dex-hint").textContent = (cat.id === "creatures" ? "Sorted by where they live. " : "")
    + (cat.id === "dishes" ? "Tap a box to tick a dish, or its name for the recipe."
      : `Tap ${cat.noun[0] === "item" ? "an item" : "a " + cat.noun[0]} to tick it.`)
    + " Saved under your username and never reset.";
  $("#dex-search").placeholder = `Search ${cat.noun[1]}`;
  $("#dex-search-label").textContent = `Search ${cat.noun[1]}`;
  for (const b of $$(".dex-filter .chip")) b.setAttribute("aria-pressed", b.dataset.filter === state.dexFilter);
  drawList(cat, have);
}
/** Redraw just the Omnidex (for search and the filter, which change nothing else). */
const renderDex = () => keepFocus(drawDex);

export function initDex() {
  $("#dex-tabs").addEventListener("keydown", (e) => {
    const i = OMNIDEX.findIndex((c) => c.id === state.dexTab), n = OMNIDEX.length;
    const j = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (j == null) return;
    e.preventDefault();
    switchCategory(OMNIDEX[j].id);
    $("#dex-tab-" + OMNIDEX[j].id).focus();
  });
  $("#dex-search").addEventListener("input", (e) => { state.dexQuery = e.target.value; renderDex(); });
  for (const b of $$(".dex-filter .chip")) b.addEventListener("click", () => { state.dexFilter = b.dataset.filter; renderDex(); });
  $("#dex-expand").addEventListener("click", () => setAllOpen(true));
  $("#dex-collapse").addEventListener("click", () => setAllOpen(false));
  addRenderer(drawDex);
}
