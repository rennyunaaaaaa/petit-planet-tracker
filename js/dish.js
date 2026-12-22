// The dish dialog: a dish's recipe and how to get it, opened from its name in the Omnidex.
// Its checkbox is the same tick as the one in the list, so ticking either updates both.
import { RECIPES, recipeUrl } from "../data/recipes.js";
import { $, el } from "./dom.js";
import { state, render, addRenderer } from "./state.js";
import { haveOf, setHave, saveUser } from "./user.js";
import { openDialog } from "./ui.js";

const dialog = () => $("#dish-dlg");
let current = null; // the dish on show

export const hasRecipe = (name) => Object.hasOwn(RECIPES, name);

export function openDish(name) {
  current = name;
  drawDish();
  openDialog(dialog());
}

function toggleHave() {
  const on = !haveOf(state.user, "dishes")[current];
  setHave(state.user, "dishes", current, on);
  saveUser();
  render(); // redraws the list and this dialog
  const box = $("#dish-have");
  box.classList.remove("pop");
  if (on) { void box.offsetWidth; box.classList.add("pop"); } // the dialog's box isn't rebuilt, so restart the bounce
}

/** "Potato (Purple)" → a chip with the tier it needs picked out. */
function slotChip(slot) {
  const [, item, tier] = slot.match(/^(.+) \((Purple|Gold)\)$/) || [];
  return el("span", { class: "dish-slot" },
    item ? [item, " ", el("span", { class: "tier tier-" + tier.toLowerCase() }, tier)] : slot);
}

function howToGet(r) {
  if (r.level) return `You learn it when your Cooking level reaches ${r.level}.`;
  if (r.free) return `Found through Free Cooking: try your own mix of ingredients in the ${r.utensil}.`;
  if (r.from) return `A secret recipe your neighbour ${r.from} teaches you.`;
  return "A secret recipe. Petit Planet Dex doesn't say how to learn it yet.";
}

function fact(label, value) {
  return value && el("div", { class: "dish-fact" }, el("dt", {}, label), el("dd", {}, value));
}

function drawDish() {
  const r = RECIPES[current];
  if (!r) return;
  const on = !!haveOf(state.user, "dishes")[current];
  $("#dish-kind").textContent = r.kind + " dish";
  $("#dish-title").textContent = current;
  const have = $("#dish-have");
  have.setAttribute("aria-pressed", on);
  have.classList.toggle("done", on);
  $("#dish-facts").replaceChildren(...[
    fact("Cooked in", r.utensil),
    fact("Energy", r.energy && "+" + r.energy),
    fact("Effect", r.effect),
  ].filter(Boolean));
  $("#dish-slots").replaceChildren(...r.slots.flatMap((s, i) => [i ? el("span", { class: "dish-plus" }, "+") : null, slotChip(s)]).filter(Boolean));
  $("#dish-how").textContent = howToGet(r);
  $("#dish-link").href = recipeUrl(current);
}

export function initDish() {
  $("#dish-have").addEventListener("click", toggleHave);
  // The list is redrawn while the dialog is open, so the name that opened it is a new button by now.
  dialog().addEventListener("close", () => {
    ($(`[data-fk="dish:${CSS.escape(current)}"]`) || $("#dex-search")).focus({ preventScroll: true });
  });
  addRenderer(() => { if (dialog().open) drawDish(); });
}
