// The info dialog, opened from a name in the Omnidex or a neighbour's info button.
//   Creatures: rarity and when and where they spawn, with a second tick for the Radiant variant.
//   Flowers: rarity and every crossbreed they're part of.
//   Furniture: where to get it, its price, its crafting recipe and how to get its Inspo Card.
//   Clothing: where to get it (Glenn's Goods, Loomix Mart, the Starsea Call gacha…) and its price.
//   Neighbours: favourite, liked and disliked gifts, birthday, routine, and what each Bond level unlocks.
// The ticks here are the same ticks as in the list, so ticking either updates both. Furniture and
// clothing details are big, so they're only loaded the first time one is opened.
import { OMNIDEX } from "../data/omnidex.js";
import { CREATURE_INFO, FLOWER_INFO, FLOWER_CROSSES } from "../data/details.js";
import { NEIGHBOUR_INFO } from "../data/neighbours.js";
import { $, el, colourFor } from "./dom.js";
import { state, render, addRenderer } from "./state.js";
import { haveOf, setHave, saveUser } from "./user.js";
import { openDialog } from "./ui.js";
import { isBirthday } from "./fun.js";
import { hasRecipe, openDish } from "./dish.js";

const dialog = () => $("#info-dlg");
let current = null; // { tab, name }; tab is an Omnidex category, or "neighbour"

/** Rarity tier of a creature or flower, or null for anything else. */
export function rarityOf(tab, name) {
  if (tab === "creatures") return CREATURE_INFO[name]?.q || null;
  if (tab === "plants") return FLOWER_INFO[name]?.q || null;
  return null;
}
const LOADED_LATER = new Set(["furniture", "clothing"]); // every item in these has details
export const hasInfo = (tab, name) => LOADED_LATER.has(tab) || !!rarityOf(tab, name);
export const hasNeighbourInfo = (name) => Object.hasOwn(NEIGHBOUR_INFO, name);

/** Each neighbour's in-game head icon (img/icon/<name>-icon.webp), or null for one without. */
const ICONS = new Set(["Yunguo", "Isaki", "Dorjelang", "Manna", "Heyu", "Harpeno", "Msafiri", "Tika", "Medowlyn", "Rebella"]);
export const neighbourIcon = (name) => (ICONS.has(name) ? `img/icon/${name.toLowerCase()}-icon.webp` : null);
/** Radiant variants are ticked separately, in their own list. */
export const RADIANT = "radiant";
export const hasRadiant = (name) => !!haveOf(state.user, RADIANT)[name];

// Each name's section and group in the Omnidex, for the line above the title.
const place = {};
for (const c of OMNIDEX) {
  place[c.id] = {};
  for (const s of c.sections) for (const g of s.groups) for (const n of g.names) place[c.id][n] = { section: s.title, group: g.group };
}
const creatureTags = OMNIDEX.find((c) => c.id === "creatures").tags || {};

// ---------- Furniture and clothing details, loaded on first use ----------
const extra = {};   // tab → its details, once loaded
const loading = {}; // tab → the load in progress
const loaders = {
  furniture: () => import("../data/furniture.js").then((m) => m.FURNITURE_INFO),
  clothing: () => import("../data/clothing.js").then((m) => m.CLOTHING_INFO),
};
const loadExtra = (tab) => (loading[tab] ||= loaders[tab]()
  .then((data) => (extra[tab] = data))
  .catch((err) => { delete loading[tab]; throw err; }));

export function openInfo(tab, name) {
  current = { tab, name };
  drawInfo();
  openDialog(dialog());
  dialog().querySelector(".dialog-body").scrollTop = 0;
  if (LOADED_LATER.has(tab) && !extra[tab]) {
    loadExtra(tab).then(() => { if (current?.name === name) drawInfo(); }, () => {
      if (current?.name === name) $("#info-extra").replaceChildren(el("p", { class: "small error" }, "Couldn't load the details. Check your connection and try again."));
    });
  }
}
export const openNeighbour = (name) => openInfo("neighbour", name);

function toggle(list, button) {
  const on = !haveOf(state.user, list)[current.name];
  setHave(state.user, list, current.name, on);
  // Having the Radiant variant means having the creature too.
  if (list === RADIANT && on) setHave(state.user, current.tab, current.name, true);
  saveUser();
  render(); // redraws the list and this dialog
  button.classList.remove("pop");
  if (on) { void button.offsetWidth; button.classList.add("pop"); }
}

// ---------- Pieces ----------
export const tierChip = (q) => el("span", { class: "tier tier-" + q.toLowerCase() }, q);
const fact = (label, ...value) => el("div", { class: "dish-fact" }, el("dt", {}, label), el("dd", {}, value));
const label = (text) => el("span", { class: "field-label" }, text);
const chips = (items, cls = "") => el("p", { class: "dish-slots" }, items.map((x) => el("span", { class: "dish-slot " + cls }, x)));
const list = (xs) => xs.join(", ");
const price = ([shop, currency, amount]) => `${amount.toLocaleString()} ${currency}` + (shop ? ` at ${shop}` : "");

/** A dish name that opens its recipe, when there is one. */
const dishChip = (n, cls = "") => hasRecipe(n)
  ? el("button", { class: "dish-slot info-link " + cls, type: "button", title: "Show the recipe", onclick: () => openDish(n) }, n)
  : el("span", { class: "dish-slot " + cls }, n);

// Where things come from, in plainer words, with the shop rotations called out.
const SOURCE_NOTES = {
  "Glenn's Goods": "Glenn's Goods · stock changes daily at 06:00",
  "Starsea Call (gacha)": "Starsea Call · gacha",
};
const source = (m) => SOURCE_NOTES[m] || m;

// ---------- Creatures ----------
const WEATHER = { Rainy: "Only when it's raining", Snowy: "Only when it's snowing" };
/** What an islet tag on a creature means, in words. */
export const ISLET_TAGS = {
  "Islet": "Lives on islets, which you reach on a Starsea Voyage",
  "Islet H83": "Lives on islets in Hexia's zone H83, which you reach on a Starsea Voyage",
  "Islet T31": "Lives on islets in Taffeh's zone T31, which you reach on a Starsea Voyage",
};

function drawCreature(name) {
  const c = CREATURE_INFO[name], p = place.creatures[name] || {};
  $("#info-kind").textContent = (p.group || "Creature").replace(/s$/, "").replace("Shore-Dweller", "Shore-dweller");
  $("#info-sci").textContent = c.sci || "";
  $("#info-sci").hidden = !c.sci;
  const tag = creatureTags[name];
  $("#info-facts").replaceChildren(...[
    fact("Rarity", tierChip(c.q)),
    fact("Where", p.section || "—"),
    tag && fact("Found", ISLET_TAGS[tag] || tag),
    fact("Time", list(c.times)),
    fact("Season", list(c.seasons)),
    fact("Habitat", list(c.habitats)),
    c.weather && fact("Weather", c.weather.map((w) => WEATHER[w] || w).join(", ")),
  ].filter(Boolean));
  $("#info-extra").replaceChildren();
}

// ---------- Flowers ----------
/** A flower in a crossbreed line: opens that flower, with the one on show picked out. */
function flowerChip(n) {
  const q = FLOWER_INFO[n]?.q || "Common", me = n === current.name;
  return el("button", {
    class: "info-flower rar-" + q.toLowerCase() + (me ? " me" : ""), type: "button", disabled: me,
    "aria-current": me ? "true" : null, title: me ? null : "Show " + n,
    onclick: () => { current = { tab: "plants", name: n }; drawInfo(); },
  }, n);
}
const crossLine = ([a, b, child]) => el("li", { class: "info-cross" },
  flowerChip(a), el("span", { class: "dish-plus" }, "+"), flowerChip(b), el("span", { class: "dish-plus" }, "="), flowerChip(child));

function drawFlower(name) {
  const f = FLOWER_INFO[name];
  $("#info-kind").textContent = (place.plants[name]?.group || "Flower") + " · flower";
  const makes = FLOWER_CROSSES.filter((x) => x[2] === name);
  const uses = FLOWER_CROSSES.filter((x) => x[2] !== name && (x[0] === name || x[1] === name));
  $("#info-facts").replaceChildren(
    fact("Rarity", tierChip(f.q)),
    fact("Grown from", f.hybrid ? "Crossbreeding only" : "Seeds or crossbreeding"),
  );
  const parts = [];
  if (makes.length) parts.push(label("How to breed it"), el("ul", { class: "info-crosses" }, makes.map(crossLine)));
  if (uses.length) parts.push(label("What it breeds"), el("ul", { class: "info-crosses" }, uses.map(crossLine)));
  if (!parts.length) parts.push(el("p", { class: "small info-note" }, "No known crossbreed makes or uses this colour."));
  $("#info-extra").replaceChildren(...parts);
}

// ---------- Furniture and clothing ----------
function drawItem(tab, name) {
  const p = place[tab][name] || {};
  $("#info-kind").textContent = (p.group || "") + (tab === "furniture" ? " · furniture" : " · clothing");
  const data = extra[tab];
  if (!data) {
    $("#info-facts").replaceChildren();
    $("#info-extra").replaceChildren(el("p", { class: "small info-note info-loading" }, "Loading details…"));
    return;
  }
  const r = data[name];
  if (!r) {
    $("#info-facts").replaceChildren();
    $("#info-extra").replaceChildren(el("p", { class: "small info-note" }, "No details for this one yet."));
    return;
  }
  $("#info-facts").replaceChildren(...[
    r.buy && fact(r.buy.length > 1 ? "Prices" : "Price", r.buy.map(price).join(" · ")),
    r.set && fact(tab === "furniture" ? "Furniture set" : "Outfit set", r.set),
  ].filter(Boolean));
  const parts = [label("How to get it"), chips(r.how.map(source), "info-source")];
  if (r.craft) {
    parts.push(label("Crafting recipe"), el("p", { class: "dish-slots" },
      r.craft.flatMap(([m, qty], i) => [i ? el("span", { class: "dish-plus" }, "+") : null,
        el("span", { class: "dish-slot" }, m, " ", el("span", { class: "qty" }, "×" + qty))]).filter(Boolean)));
  }
  if (r.card) {
    parts.push(label("Inspo Card"), el("p", { class: "small info-note" }, "Learning its Inspo Card unlocks the recipe at the DIY Bench. You can get the card from:"),
      chips(r.card.map(source), "info-source"));
  }
  $("#info-extra").replaceChildren(...parts);
}

// ---------- Neighbours ----------
/** Official splash art for each neighbour (img/neighbours/<name>.webp), used under HoYoverse's fan creation
    rules (non-commercial, with the copyright notice in the footer). `tint` colours the backdrop behind it.
    The job and quote come from planet.hoyoverse.com, which has them for the neighbours it features. */
const NEIGHBOUR_ART = {
  Medowlyn: { src: "img/neighbours/medowlyn.webp", job: "Plushie Designer", tint: "#f6d9e4",
    quote: "The softest memories make the gentlest plushies." },
  Heyu: { src: "img/neighbours/heyu.webp", job: "Hot Spring Innkeeper", tint: "#f3dcd6",
    quote: "A quick divination told me we'd have a special guest today. Hmm? That must be you." },
  Rebella: { src: "img/neighbours/rebella.webp", job: "Gemsmith", tint: "#d5eef0",
    quote: "Where to get lost tomorrow? Wherever I feel like it!" },
  Yunguo: { src: "img/neighbours/yunguo.webp", tint: "#f8dcc4" },
  Isaki: { src: "img/neighbours/isaki.webp", tint: "#f5e2b8" },
  Dorjelang: { src: "img/neighbours/dorjelang.webp", tint: "#f1d9c9" },
  Harpeno: { src: "img/neighbours/harpeno.webp", tint: "#dfe6f2" },
  Msafiri: { src: "img/neighbours/msafiri.webp", tint: "#dcecd6" },
  Tika: { src: "img/neighbours/tika.webp", tint: "#e3efc8" },
  Manna: { src: "img/neighbours/manna.webp", tint: "#f6dcc0" },
};

/** The banner across the top of a neighbour's dialog: their official art where there is some, otherwise a
    shorter strip with their icon, tinted in their colour from the daily list. Hidden for everything else. */
function drawArt(name) {
  const isNb = current?.tab === "neighbour", art = isNb && NEIGHBOUR_ART[name], icon = isNb && !art && neighbourIcon(name);
  const fig = $("#info-art"), img = $("#info-art-img"), src = art ? art.src : icon;
  fig.hidden = !src;
  $("#info-quote").hidden = !art?.quote;
  if (!src) return;
  fig.classList.toggle("is-icon", !art);
  fig.style.setProperty("--tint", art ? art.tint : colourFor(name));
  if (art?.quote) $("#info-quote").textContent = "“" + art.quote + "”";
  if (img.getAttribute("src") === src) return; // a redraw while open: keep the picture as it is
  // Fade in once loaded, so a slow connection shows the tinted backdrop rather than a half-drawn picture.
  img.classList.remove("loaded");
  img.onload = () => img.classList.add("loaded");
  img.alt = art ? name + ", official art" : name + "'s icon";
  img.src = src;
  if (img.complete && img.naturalWidth) img.classList.add("loaded");
}

function drawNeighbour(name) {
  const n = NEIGHBOUR_INFO[name], art = NEIGHBOUR_ART[name];
  $("#info-kind").textContent = art?.job ? "Neighbour · " + art.job : "Neighbour";
  $("#info-facts").replaceChildren(...[
    fact("Birthday", n.birthday),
    n.out && fact("Goes out", n.out),
    n.home && fact("Returns home", n.home),
  ].filter(Boolean));
  const parts = [];
  if (n.loves.length) parts.push(label("Favourite gifts"), el("p", { class: "dish-slots" }, n.loves.map((g) => dishChip(g, "gift-love"))));
  if (n.likes.length) parts.push(label("Likes"), chips(n.likes, "gift-like"));
  if (n.dislikes.length) parts.push(label("Dislikes"), chips(n.dislikes, "gift-dislike"));
  if (n.likes.length || n.dislikes.length) parts.push(el("p", { class: "tiny muted" }, "A tag covers every item that has it: #Green means anything green."));
  if (n.recipes.length) parts.push(label("Signature recipe" + (n.recipes.length > 1 ? "s" : "")), el("p", { class: "dish-slots" }, n.recipes.map((r) => dishChip(r))));
  if (n.bond.length) {
    parts.push(label("Bond levels"), el("ol", { class: "bond-track" }, n.bond.map((b) => el("li", { class: "bond-step" },
      el("span", { class: "bond-lv", "aria-label": "Level " + b.lv }, b.lv),
      el("div", { class: "bond-body" },
        el("p", { class: "bond-title" }, b.title, " ", el("span", { class: "bond-rank" }, "· " + b.rank)),
        b.quest && el("p", { class: "bond-quest" }, "Reach it with the quest ", el("b", {}, b.quest)),
        el("ul", { class: "bond-unlocks" }, b.unlocks.map(([u, d]) => el("li", {}, el("b", {}, u), d && " · " + d))))))));
  }
  if (n.growth.length) {
    parts.push(label("Growth rewards"), el("ul", { class: "growth-list" }, n.growth.map(([lv, reward]) =>
      el("li", {}, el("span", { class: "bond-lv small-lv" }, lv), reward))));
  }
  if (state.user && isBirthday(name, state.user.day)) {
    parts.unshift(el("p", { class: "bday-note" }, el("span", { "aria-hidden": "true" }, "🎂 "),
      `Happy birthday, ${name}! A favourite gift goes down especially well today.`));
  }
  $("#info-extra").replaceChildren(...parts);
}

// ---------- Drawing ----------
function drawInfo() {
  if (!current) return;
  const { tab, name } = current, isNeighbour = tab === "neighbour";
  $("#info-title").textContent = name;
  $("#info-sci").hidden = true;
  drawArt(name);
  const have = $("#info-have");
  have.hidden = isNeighbour;
  if (!isNeighbour) {
    const on = !!haveOf(state.user, tab)[name];
    have.setAttribute("aria-pressed", on);
    have.classList.toggle("done", on);
  }
  const radiant = $("#info-radiant"), rOn = hasRadiant(name);
  radiant.hidden = tab !== "creatures";
  radiant.setAttribute("aria-pressed", rOn);
  radiant.classList.toggle("done", rOn);
  dialog().classList.toggle("is-neighbour", isNeighbour);
  if (tab === "creatures") drawCreature(name);
  else if (tab === "plants") drawFlower(name);
  else if (isNeighbour) drawNeighbour(name);
  else drawItem(tab, name);
}

export function initInfo() {
  $("#info-have").addEventListener("click", (e) => toggle(current.tab, e.currentTarget));
  $("#info-radiant").addEventListener("click", (e) => toggle(RADIANT, e.currentTarget));
  // The list is redrawn while the dialog is open, so the button that opened it is a new one by now.
  dialog().addEventListener("close", () => {
    const key = (current?.tab === "neighbour" ? "nbinfo:" : "info:") + (current?.name || "");
    ($(`[data-fk="${CSS.escape(key)}"]`) || (current?.tab === "neighbour" ? $("#nb-grid") : $("#dex-search")))?.focus({ preventScroll: true });
  });
  addRenderer(() => { if (dialog().open) drawInfo(); });
}
