// The Omnidex checklist: a tab per category, search, the All / Missing / Have / Out now filter, and long
// categories folded into sections (creature areas get their own colour).
import { OMNIDEX } from "../data/omnidex.js";
import { syncSkySeason } from "./sky.js";
import { $, $$, el, checkIcon, chevronIcon } from "./dom.js";
import { state, render, renderExcept, addRenderer } from "./state.js";
import { store, KEYS } from "./store.js";
import { haveOf, setHave, saveUser } from "./user.js";
import { undoToast, countEl, setCount, keepFocus } from "./ui.js";
import { norm } from "./scanner.js";
import { hasRecipe, openDish } from "./dish.js";
import { hasInfo, openInfo, rarityOf, hasRadiant, ISLET_TAGS } from "./info.js";
import { CREATURE_INFO } from "../data/details.js";

/** Every name in each category, by category id. */
export const NAMES = Object.fromEntries(OMNIDEX.map((c) => [c.id, c.sections.flatMap((s) => s.groups.flatMap((g) => g.names))]));
/** The category being shown. */
export const currentCat = () => OMNIDEX.find((c) => c.id === state.dexTab);

const countIn = (names, have) => names.reduce((n, name) => n + (have[name] ? 1 : 0), 0);

// ---------- Out now ----------
// The game's season, time of day and weather belong to each planet, so the page can't tell them from the
// clock: the player sets them, and they're kept with their progress (u.now).
const NOW_DEFAULT = { season: "Spring", time: "Daytime", weather: "Clear" };
const nowOf = (u) => ({ ...NOW_DEFAULT, ...u.now });
const ISLET_SECTION = "Season of Snowfall islet";
/** Whether a creature spawns on the planet itself in these conditions (islet ones never do). */
function outNow(name, tag, now) {
  const c = CREATURE_INFO[name];
  if (!c || (tag && tag.startsWith("Islet"))) return false;
  const any = (list, val, all) => !list || list.includes(all) || list.includes(val);
  return any(c.seasons, now.season, "All Seasons") && any(c.times, now.time, "All Day")
    && (!c.weather || c.weather.includes(now.weather));
}

export function switchCategory(id, keepQuery = false) {
  if (id === state.dexTab) return;
  state.dexTab = id;
  state.scan = null;
  // A search in one category would make the next look empty, unless we came here from "Found in …".
  if (!keepQuery) { state.dexQuery = ""; $("#dex-search").value = ""; }
  store.set(KEYS.dexTab, id);
  render(); // the scan tip names the category too
  fadeIn($("#dex-groups"));
}

/** Restart a short fade-in on a freshly drawn part of the list. */
function fadeIn(node) {
  node.classList.remove("list-in"); void node.offsetWidth; node.classList.add("list-in");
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

/** Mark the section headings that are stuck to the top right now, so they can float as a card. */
let stuckFrame = 0;
function markStuck() {
  stuckFrame = 0;
  for (const h of $$("#dex-groups .dex-section.fold > summary")) {
    const top = parseFloat(getComputedStyle(h).top), r = h.getBoundingClientRect(), end = h.parentElement.getBoundingClientRect().bottom;
    const stuck = h.parentElement.open && r.top <= top + 0.5 && end > r.bottom + 1 && scrollY > 0;
    h.classList.toggle("stuck", stuck);
  }
}
const queueStuck = () => { if (!stuckFrame) stuckFrame = requestAnimationFrame(markStuck); };

/** One heading and its contents: a <details> fold in long categories, a plain section otherwise. */
function dexBlock(cat, { key, main, title, names, body, fold, searching, area, note, openByDefault = false, toCatch = null }) {
  const count = [countIn(names, haveOf(state.user, cat.id)), names.length];
  // Out now shows what's left to catch in each group, not how many of the group you have.
  const countNode = () => (toCatch == null ? countEl(...count) : el("span", { class: "count to-catch" }, `${toCatch} to catch`));
  const cls = (main ? "dex-section" : "dex-group") + (area ? " area " + area.cls : "");
  const head = el("div", { class: "dex-head" },
    el("div", { class: "dex-title-row" },
      el(main ? "h4" : "h5", { class: "dex-title" }, title),
      area && el("span", { class: "area-badge" }, area.badge)),
    note && el("p", { class: "dex-note" }, note));
  if (!fold) return Object.assign(el("section", { class: cls }, el("div", { class: "dex-head-row" }, head, countNode()), body), { _names: names });

  const d = el("details", { class: cls + " fold", open: searching || isOpen(cat.id, key, openByDefault) });
  d._names = names; // so a tick can update this heading's count without redrawing the list
  const summary = el("summary", { class: "dex-head-row" }, head, countNode(), chevronIcon());
  d.append(summary, el("div", { class: "fold-body" }, body));
  if (main) stickyHeads.observe(summary);
  // Opening by hand fades the contents in (not when the list is redrawn with it already open).
  summary.addEventListener("click", () => { d._byHand = true; });
  d.addEventListener("toggle", () => {
    if (d.open && d._byHand) fadeIn(d.querySelector(":scope > .fold-body"));
    d._byHand = false;
    // Opened for a search, Out now or a rarity: not remembered.
    if (!state.dexQuery.trim() && state.dexFilter !== "now" && !(RARITY_TABS.has(cat.id) && state.dexRarity !== "any")) setOpen(cat.id, key, d.open);
  });
  return d;
}

/** Tick or untick an item. With a filter on, the item vanishes straight away, so offer to take it back.
    `on` is whether it was ticked before this tap. */
function toggleHave(name, on) {
  const tab = state.dexTab;
  setHave(state.user, tab, name, !on); saveUser();
  // With every item showing, only this row and the counts change, so patch those: rebuilding
  // a long list on every tap is slow on phones. A filter that hides the row redraws the list.
  if (state.dexFilter === "all" && patchTick(tab, name, !on)) renderExcept(drawDex); else render();
  if (!on) popTick(name);
  const gone = ((state.dexFilter === "missing" || state.dexFilter === "now") && !on) || (state.dexFilter === "have" && on);
  if (gone) undoToast(`${on ? "Unticked" : "Ticked"} ${name}`, () => { setHave(state.user, tab, name, on); saveUser(); render(); });
}

/** Show a new tick on the row that is already drawn, and refresh the counts around it. */
function patchTick(tab, name, now) {
  const box = $(`#dex-groups [data-fk="dex:${CSS.escape(name)}"]`), item = box?.closest(".dex-item");
  if (!item) return false;
  item.classList.toggle("done", now);
  box.setAttribute("aria-pressed", now);
  const have = haveOf(state.user, tab);
  for (let b = item.closest(".dex-group, .dex-section"); b; b = b.parentElement.closest(".dex-group, .dex-section")) {
    const count = b.querySelector(":scope > .dex-head-row > .count");
    if (count && b._names) setCount(count, countIn(b._names, have), b._names.length);
  }
  setCount($("#dex-count"), countIn(NAMES[tab], have), NAMES[tab].length);
  const sub = $(`#dex-tab-${tab} .subtab-count`);
  if (sub) sub.textContent = `${countIn(NAMES[tab], have)}/${NAMES[tab].length}`;
  return true;
}
/** Whether the item is ticked right now: rows outlive a tap, so they can't remember it themselves. */
const isHad = (name) => !!haveOf(state.user, state.dexTab)[name];

// A plain space (not a margin) sits between name and tag, so a tag that wraps starts flush left.
const tagEl = (tag) => el("span", { class: "dex-tag", title: ISLET_TAGS[tag] || null }, tag);
const nameKids = (name, tag) => [name, tag && " ", tag && tagEl(tag)];

/** Purple and Gold creatures and flowers have their name picked out in that colour. */
const rarityClass = (name) => {
  const q = rarityOf(state.dexTab, name);
  return q === "Purple" || q === "Gold" ? " rar-" + q.toLowerCase() : "";
};

function dexItem(name, have, tag) {
  const on = !!have[name], tab = state.dexTab;
  if (tab === "dishes" && hasRecipe(name)) return openableItem(name, on, tag, { fk: "dish", sr: ", recipe", open: () => openDish(name) });
  if (hasInfo(tab, name)) {
    return openableItem(name, on, tag, {
      fk: "info", sr: ", details", open: () => openInfo(tab, name), cls: rarityClass(name),
      radiant: tab === "creatures" && hasRadiant(name),
    });
  }
  return el("button", {
    class: "dex-item" + (on ? " done" : ""), type: "button", "aria-pressed": on, "data-fk": "dex:" + name,
    onclick: () => toggleHave(name, isHad(name)),
  }, el("span", { class: "check", "aria-hidden": "true" }, checkIcon()),
     el("span", { class: "dex-name" }, nameKids(name, tag)));
}

/** A row with two buttons: the box ticks it, the name opens its recipe or details. */
function openableItem(name, on, tag, { fk, sr, open, cls = "", radiant = false }) {
  return el("div", { class: "dex-item dish" + cls + (on ? " done" : "") },
    el("button", {
      class: "dish-tick", type: "button", "aria-pressed": on, "aria-label": name, "data-fk": "dex:" + name,
      onclick: () => toggleHave(name, isHad(name)),
    }, el("span", { class: "check", "aria-hidden": "true" }, checkIcon())),
    el("button", {
      class: "dish-open", type: "button", "aria-haspopup": "dialog", "data-fk": fk + ":" + name,
      onclick: open,
    }, el("span", { class: "dex-name" }, el("span", { class: "rar-name" }, name),
         radiant && [" ", el("span", { class: "radiant-tag", title: "You have the Radiant variant" }, "✦ Radiant")],
         tag && [" ", tagEl(tag)],
         el("span", { class: "sr-only" }, sr)),
       el("span", { class: "dish-go", "aria-hidden": "true" }, chevronIcon())));
}

/** Bounce the new tick by hand: after a redraw, the row is a new element that never saw the tap. */
export const popTick = (name) => $(`[data-fk="dex:${CSS.escape(name)}"]`)?.classList.add("pop");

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
  // On phones the buttons scroll sideways: keep the chosen one in view.
  const box = $("#dex-tabs"), sel = $("#dex-tab-" + cat.id);
  if (box.scrollWidth > box.clientWidth && sel && (sel.offsetLeft < box.scrollLeft || sel.offsetLeft + sel.offsetWidth > box.scrollLeft + box.clientWidth)) {
    box.scrollLeft = sel.offsetLeft - 16;
  }
}

function emptyNote(cat, q) {
  const tier = RARITY_TABS.has(cat.id) && state.dexRarity !== "any" ? (state.dexRarity === "Common" ? "white" : state.dexRarity) + " " : "";
  return el("p", { class: "muted small dex-empty" },
    state.dexFilter === "now" && !q ? `Nothing ${tier ? tier.trim() + " " : "new "}is out in these conditions. Try another time of day or weather.`
    : state.dexFilter === "missing" && !q ? `You've found every ${tier}${cat.noun[0]}.`
    : state.dexFilter === "have" && tier && !q ? `You haven't found any ${tier}${cat.noun[1]} yet.`
    : tier && !q ? `No ${tier}${cat.noun[1]} here.`
      : q ? `No ${cat.noun[1]} match “${state.dexQuery.trim()}”.` : `No ${cat.noun[1]} match.`);
}

// ---------- Search ----------
/** Edit distance counting a swap of two neighbouring letters as one edit ("chiar" → "chair"). */
function typos(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
/** A searched word is close to a word in a name if it's a slip away from it, or from how it starts. */
function nearWord(qw, w) {
  if (qw.length < 4) return w.startsWith(qw);
  const max = qw.length >= 8 ? 2 : 1;
  return typos(qw, w) <= max || (w.length > qw.length && typos(qw, w.slice(0, qw.length)) <= max);
}
const nearName = (name, q) => { const words = norm(name).split(" "); return q.split(" ").every((qw) => words.some((w) => nearWord(qw, w))); };

/** How to match a search: by the text as typed, or, when nothing anywhere has it, by close spellings. */
function searchFor(q) {
  if (!q) return { has: () => true, close: false };
  const exact = (name) => norm(name).includes(q);
  if (OMNIDEX.some((c) => NAMES[c.id].some(exact))) return { has: exact, close: false };
  return { has: (name) => nearName(name, q), close: true };
}

/** Searching looks in the other categories too, so a name in the wrong tab isn't a dead end. */
function elsewhereLine(cat, search, shownAny) {
  const hits = OMNIDEX.filter((c) => c.id !== cat.id)
    .map((c) => ({ c, n: NAMES[c.id].filter(search.has).length }))
    .filter((x) => x.n);
  if (!hits.length) return null;
  return el("p", { class: "dex-elsewhere small" + (shownAny ? "" : " dex-empty") }, shownAny ? "Also in " : "Found in ",
    hits.map(({ c, n }, i) => [i ? ", " : "", el("button", {
      class: "link-btn", type: "button", "data-fk": "else:" + c.id,
      onclick: () => { switchCategory(c.id, true); $("#dex-search").focus({ preventScroll: true }); },
    }, `${c.label} (${n})`)]), ".");
}

// The Rarity filter: creatures and flowers have a tier (crops among the plants don't).
const RARITY_TABS = new Set(["creatures", "plants"]);
// The tiers each of those has (creatures come in Common, Purple and Gold; flowers in Blue too).
const RARITY_TIERS = Object.fromEntries([...RARITY_TABS].map((tab) => [tab, new Set(NAMES[tab].map((n) => rarityOf(tab, n)).filter(Boolean))]));

function drawList(cat, have) {
  // Item names are in English, so a search with no Latin letters or digits in it (say, in Korean) matches nothing,
  // rather than being read as an empty search that shows everything.
  const typed = state.dexQuery.trim(), q = norm(typed);
  const search = typed && !q ? { has: () => false, close: false } : searchFor(q);
  const fold = FOLDING.has(cat.id), tags = cat.tags || {}, blocks = [];
  const catchNow = state.dexFilter === "now", now = nowOf(state.user);
  let toCatch = 0;
  const tier = RARITY_TABS.has(cat.id) ? state.dexRarity : "any";
  const keep = (name) => (catchNow ? !have[name] && outNow(name, tags[name], now)
    : state.dexFilter === "all" || (state.dexFilter === "have") === !!have[name]) && search.has(name)
    && (tier === "any" || rarityOf(cat.id, name) === tier);
  stickyHeads.disconnect();
  for (const s of cat.sections) {
    if (catchNow && s.title === ISLET_SECTION) continue;
    const groups = s.groups.flatMap((g) => {
      const names = g.names.filter(keep);
      toCatch += catchNow ? names.length : 0;
      return names.length ? [dexBlock(cat, {
        key: groupKey(s, g), main: !s.title, title: g.group, fold, searching: !!q || catchNow || tier !== "any",
        names: g.names, toCatch: catchNow ? names.length : null,
        body: el("div", { class: "dex-grid" }, names.map((name) => dexItem(name, have, tags[name]))),
      })] : [];
    });
    if (!groups.length) continue;
    if (!s.title) { blocks.push(...groups); continue; } // groups without a section heading stand on their own
    const all = s.groups.flatMap((g) => g.names);
    groups.forEach((g) => g.classList.add("dex-sub"));
    blocks.push(dexBlock(cat, {
      key: "s:" + s.title, main: true, title: s.title, fold, searching: !!q || catchNow || tier !== "any", area: AREAS[s.title], note: s.note,
      names: all, body: groups, openByDefault: true,
      toCatch: catchNow ? groups.reduce((n, g) => n + g.querySelectorAll(".dex-item").length, 0) : null,
    }));
  }
  const shownAny = blocks.length > 0;
  const elsewhere = q && elsewhereLine(cat, search, shownAny);
  const closeNote = search.close && shownAny
    && el("p", { class: "dex-elsewhere small" }, `Nothing is spelled “${state.dexQuery.trim()}”, so here are close matches.`);
  $("#dex-bulk").hidden = !fold;
  const outLine = catchNow && shownAny && el("p", { class: "dex-out-total" },
    el("strong", {}, String(toCatch)), ` creature${toCatch === 1 ? "" : "s"} to catch`);
  $("#dex-groups").replaceChildren(...(shownAny ? [outLine, closeNote, elsewhere, ...blocks] : [emptyNote(cat, typed), elsewhere]).filter(Boolean));
}

function drawDex() {
  // Hidden behind the daily list, the Omnidex waits: switching views redraws it anyway.
  if (state.view !== "dex") return;
  const u = state.user, cat = currentCat(), have = haveOf(u, cat.id), all = NAMES[cat.id];
  drawCategoryTabs(u, cat);
  $("#dex-title").textContent = cat.label;
  setCount($("#dex-count"), countIn(all, have), all.length);
  // One line on how to use the list; the rest waits behind the "?" so the list starts higher on phones.
  $("#dex-hint-text").textContent = cat.id === "dishes" ? "Tap a box to tick a dish, or its name for the recipe."
    : cat.id === "creatures" ? "Tap a box to tick a creature, or its name for when and where it spawns."
    : cat.id === "plants" ? "Tap a box to tick a plant, or a flower's name for its rarity and how to breed it."
    : cat.id === "furniture" ? "Tap a box to tick a piece, or its name for where to get it, its crafting recipe and Inspo Card."
    : cat.id === "clothing" ? "Tap a box to tick an item, or its name for where to buy it."
    : `Tap ${cat.noun[0] === "item" ? "an item" : "a " + cat.noun[0]} to tick it.`;
  $("#dex-hint-more").textContent = (cat.id === "creatures"
    ? "Sorted by where they live. An Islet tag means islets you reach on a Starsea Voyage (H83 and T31 are zones). Purple and Gold names are the rarer ones. "
    : "") + "Ticks are saved under your username and never reset.";
  $("#dex-search").placeholder = `Search ${cat.noun[1]}`;
  $("#dex-search-label").textContent = `Search ${cat.noun[1]}`;
  // Out now is for creatures only; elsewhere it falls back to Missing, its nearest cousin, and comes back
  // on Creatures unless another filter was picked in the meantime.
  if (state.dexFilter === "now" && cat.id !== "creatures") { state.dexFilter = "missing"; state.nowAway = true; }
  else if (state.nowAway && cat.id === "creatures") { state.dexFilter = "now"; state.nowAway = false; }
  $("#filter-now").hidden = cat.id !== "creatures";
  // Rarity, for creatures and plants: only creatures have no Blue tier, so it falls back to All there.
  const tiers = RARITY_TIERS[cat.id];
  if (tiers && state.dexRarity !== "any" && !tiers.has(state.dexRarity)) state.dexRarity = "any";
  $("#dex-rarity").hidden = !tiers;
  for (const b of $$("#dex-rarity .chip")) {
    b.hidden = !!tiers && b.dataset.rar !== "any" && !tiers.has(b.dataset.rar);
    b.setAttribute("aria-pressed", b.dataset.rar === state.dexRarity);
  }
  for (const b of $$(".dex-filter .chip")) b.setAttribute("aria-pressed", b.dataset.filter === state.dexFilter);
  $("#dex-now").hidden = state.dexFilter !== "now";
  const now = nowOf(u);
  for (const g of $$("#dex-now [data-now]")) for (const b of g.children) b.setAttribute("aria-pressed", b.dataset.val === now[g.dataset.now]);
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
  addEventListener("scroll", queueStuck, { passive: true });
  addEventListener("resize", queueStuck);
  addRenderer(queueStuck);
  $("#dex-search").addEventListener("input", (e) => { state.dexQuery = e.target.value; renderDex(); });
  for (const b of $$(".dex-filter .chip")) b.addEventListener("click", () => { state.dexFilter = b.dataset.filter; state.nowAway = false; renderDex(); });
  for (const g of $$("#dex-now [data-now]")) for (const b of g.children) b.addEventListener("click", () => {
    const u = state.user;
    u.now = { ...nowOf(u), [g.dataset.now]: b.dataset.val };
    saveUser();
    renderDex();
    syncSkySeason(); // the sky follows the planet's season
  });
  for (const b of $$("#dex-rarity .chip")) b.addEventListener("click", () => { state.dexRarity = b.dataset.rar; renderDex(); });
  $("#dex-hint-btn").addEventListener("click", (e) => {
    const more = $("#dex-hint-more"), open = more.hidden;
    more.hidden = !open;
    e.currentTarget.setAttribute("aria-expanded", open);
  });
  $("#dex-expand").addEventListener("click", () => setAllOpen(true));
  $("#dex-collapse").addEventListener("click", () => setAllOpen(false));
  addRenderer(drawDex);
}
