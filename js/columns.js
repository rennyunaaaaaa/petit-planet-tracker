// The daily cards in evenly filled columns on wider screens. The browser's own columns pour cards in page
// order and can only break between them, so a few tall cards leave one column far longer than the rest.
// Here each card is measured and given a column so the tallest column is as short as it can be, keeping
// cards in reading order within each column. Cards sit in a grid of 1px rows, spanning their own height.
//
// Columns are only reshuffled when the set of cards, the number of columns, Edit list or Hide finished
// changes. A tick that makes a card shorter just closes the gap, so nothing jumps under a finger.
import { $$ } from "./dom.js";
import { state } from "./state.js";

const GAP = 16;          // space under each card (matches .card's margin)
const NEAR = 24;         // layouts within this many pixels of the best count as equally good
let plan = null, planKey = "", watched = [];
const watcher = new ResizeObserver(() => placeCards());

const columnsFor = (width) => (width >= 1200 ? 3 : width >= 700 ? 2 : 1);
const nameOf = (card) => card.querySelector("h3")?.textContent || "";

/** The column for each card: the shortest tallest column, and among near ties the one that keeps
    earlier cards further left, so the page still reads from the top left. */
function bestPlan(heights, n) {
  const m = heights.length, cols = new Array(m).fill(0);
  let best = null, bestMax = Infinity, bestLean = Infinity;
  const tryAll = (i, sums) => {
    if (i === m) {
      const max = Math.max(...sums);
      const lean = cols.reduce((s, c, k) => s + c * (m - k), 0);
      if (max < bestMax - NEAR || (max <= bestMax + NEAR && lean < bestLean)) {
        if (max < bestMax) bestMax = max;
        best = cols.slice(); bestLean = lean;
      }
      return;
    }
    for (let c = 0; c < n; c++) {
      if (i === 0 && c > 0) break; // the first card always starts the first column
      cols[i] = c; sums[c] += heights[i] + GAP;
      tryAll(i + 1, sums);
      sums[c] -= heights[i] + GAP;
    }
  };
  tryAll(0, new Array(n).fill(0));
  return best;
}

/** Lay out the daily cards. Runs after every redraw, and when a card or the page changes size. */
export function placeCards() {
  const box = document.querySelector(".daily-cols");
  if (!box) return;
  watcher.observe(box); // runs this again once the list is on screen (it's drawn behind the welcome screen)
  if (state.view !== "daily" || !box.offsetWidth) return;
  const n = columnsFor(box.parentElement.clientWidth);
  const cards = $$(".daily-cols .card").filter((c) => !c.hidden);
  if (cards.length !== watched.length || cards.some((c, i) => c !== watched[i])) {
    watcher.disconnect();
    watcher.observe(box);
    for (const c of cards) watcher.observe(c);
    watched = cards;
  }
  if (n === 1 || cards.length < 2) {
    box.classList.remove("masonry");
    for (const c of cards) c.style.gridColumn = c.style.gridRow = "";
    return;
  }
  box.classList.add("masonry");
  box.style.setProperty("--cols", n);
  const heights = cards.map((c) => c.offsetHeight);
  const key = [n, state.edit, state.hideDone, ...cards.map(nameOf)].join("|");
  if (key !== planKey || !plan || plan.length !== cards.length) { plan = bestPlan(heights, n); planKey = key; }
  const tops = new Array(n).fill(1);
  cards.forEach((c, i) => {
    const col = plan[i];
    c.style.gridColumn = String(col + 1);
    c.style.gridRow = `${tops[col]} / span ${heights[i] + GAP}`;
    tops[col] += heights[i] + GAP;
  });
}
