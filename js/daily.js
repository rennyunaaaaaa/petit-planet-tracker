// The daily list (built-in tasks, neighbours, your own tasks) and today's progress ring.
import { TASKS, NEIGHBOURS } from "../data/tasks.js";
import { $, el, checkIcon, moonIcon, infoIcon, colourFor, reduceMotion, later } from "./dom.js";
import { hasNeighbourInfo, openNeighbour, neighbourIcon } from "./info.js";
import { meteorShower, setFestive } from "./sky.js";
import { OMNIDEX } from "../data/omnidex.js";
import { NAMES, switchCategory } from "./dex.js";
import { state, render, addRenderer } from "./state.js";
import { store, KEYS } from "./store.js";
import { saveUser, markSeen, isActive, customKey, isSkipped, setSkip, totals, streak, haveOf, finishedADay } from "./user.js";
import { toast, undoToast, countEl, setCount } from "./ui.js";
import { placeCards } from "./columns.js";
import { isBirthday, partyHat, milestoneToday, onCatch } from "./fun.js";

const RING = 314.16; // the progress ring's circumference (2π × 50)

export function streakText(u) {
  const days = streak(u);
  if (!days) return "Finish today's list to start a streak";
  if (milestoneToday(u)) return `★ ${days}-day streak!`;
  const t = totals(u);
  return t.total > 0 && t.done >= t.total ? `${days}-day streak` : `${days}-day streak, finish today to make it ${days + 1}`;
}

/** Save a change to the daily list and redraw. `popId` makes that task's tick bounce.
    Returns true when this change finished the day, by a tick or by a "Not today". */
let shownComplete = false; // whether the day was finished when the ring was last drawn (the change is already made by the time commit runs)
function commit(popId) {
  const wasComplete = shownComplete;
  saveUser();
  render();
  if (popId) {
    const row = document.getElementById("t-" + popId)?.closest(".task");
    if (row?.classList.contains("done")) {
      row.classList.add("pop");
      // With "Hide finished" on, let the tick show before the row goes, so it doesn't feel like a mis-tap.
      if (state.hideDone && !reduceMotion()) {
        row.classList.add("leaving");
        later(300, () => row.classList.add("fading"));
        later(500, () => row.classList.remove("leaving", "fading"));
      }
    }
  }
  const after = totals(state.user);
  const finished = !state.edit && !wasComplete && after.total > 0 && after.done === after.total;
  if (finished) { const m = milestoneToday(state.user); toast(m ? `All done: that's a ${m}-day streak!` : "All done for today"); celebrate(); }
  return finished;
}

/** The whole day is done: the ring glows and a meteor shower crosses the sky. The last tasks sit
    near the bottom, so the page first glides back up to the ring and the sky, then plays. */
function celebrate() {
  if (reduceMotion()) return;
  const play = () => {
    const card = $(".progress-card");
    card.classList.remove("celebrate"); void card.offsetWidth; card.classList.add("celebrate");
    later(1700, () => card.classList.remove("celebrate"));
    meteorShower();
  };
  if (scrollY < 2) return play();
  let played = false;
  // Two frames after the scroll ends, so the sky has noticed it is back in view and is running.
  const go = () => {
    if (played) return;
    played = true; removeEventListener("scrollend", go);
    requestAnimationFrame(() => requestAnimationFrame(play));
  };
  if ("onscrollend" in window) addEventListener("scrollend", go);
  else setTimeout(go, 1500); // browsers without scrollend
  scrollTo({ top: 0, behavior: "smooth" });
}

/** One row: a checkbox with its label and hint, the moon ("Not today") button, and the edit button. */
function taskRow({ id, label, hint, link, until, checked, onToggle, onEditTap, editControl, hiddenTask, skipped, onSkip }) {
  const input = el("input", { type: "checkbox", id: "t-" + id, "aria-label": label + (skipped ? " (not today)" : ""), "data-fk": "task:" + id });
  input.checked = checked;
  const skipBtn = onSkip && !checked && el("button", {
    class: "icon-btn skip-btn", type: "button", "aria-pressed": !!skipped, "data-fk": "skip:" + id,
    title: skipped ? "Put back on today's list" : "Not today",
    "aria-label": (skipped ? "Put back on today's list: " : "Not today: ") + label,
    onclick: () => onSkip(!skipped),
  }, moonIcon());
  const li = el("li", { class: "task" + (checked ? " done" : "") + (hiddenTask ? " hidden-task" : "") + (skipped ? " skipped" : "") },
    el("label", { for: "t-" + id, class: "check", "aria-hidden": "true" }, checkIcon()),
    input,
    el("div", { class: "task-text" },
      el("span", { class: "task-label" }, label,
        until && el("span", { class: "season" }, "Seasonal"),
        skipped && el("span", { class: "skip-tag" }, "Not today")),
      hint && el("span", { class: "task-hint" }, hint),
      link && !state.edit && el("a", {
        class: "task-link", href: link.url, target: "_blank", rel: "noopener", title: link.title,
      }, link.label, " ↗")),
    skipBtn,
    editControl);
  // The whole row is the tap target. While editing, a tap does the row's edit action instead of ticking it.
  const toggle = () => (state.edit ? onEditTap?.() : onToggle(!li.classList.contains("done")));
  li.addEventListener("click", (e) => { if (e.target.closest(".icon-btn, .task-link")) return; e.preventDefault(); toggle(); });
  input.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); } });
  li.tabIndex = -1;
  return li;
}

/** Edit list: hide a built-in task, or bring a hidden one back. */
function toggleHidden(u, id, hidden) {
  if (hidden) delete u.hidden[id]; else u.hidden[id] = true;
  delete u.done[id];
  commit();
}

function drawGroups(u) {
  const cards = [];
  for (const g of TASKS) {
    const items = g.items.filter((t) => isActive(t, u.day) && (state.edit || !u.hidden[t.id]));
    if (!items.length) continue;
    const counted = items.filter((t) => !u.hidden[t.id] && !isSkipped(u, t.id));
    const list = el("ul", { class: "task-list" }, items.map((t) => {
      const hidden = !!u.hidden[t.id];
      return taskRow({
        id: t.id, label: t.label, hint: t.hint, link: t.link, until: t.until, checked: !hidden && !!u.done[t.id], hiddenTask: hidden,
        skipped: !hidden && isSkipped(u, t.id),
        onSkip: state.edit || hidden ? null : (on) => { setSkip(u, t.id, on); if (on) delete u.done[t.id]; commit(); },
        onToggle: (on) => {
          if (on) u.done[t.id] = true; else delete u.done[t.id];
          setSkip(u, t.id, false);
          const finished = commit(t.id);
          if (on && state.hideDone) undoToast(finished ? "All done for today" : `Ticked ${t.label}`, () => { delete u.done[t.id]; commit(); });
        },
        onEditTap: () => toggleHidden(u, t.id, hidden),
        editControl: state.edit && el("button", {
          class: "icon-btn", type: "button", title: hidden ? "Show this task" : "Hide this task",
          "aria-label": (hidden ? "Show " : "Hide ") + t.label,
          onclick: () => toggleHidden(u, t.id, hidden),
        }, hidden ? "＋" : "－"),
      });
    }));
    cards.push(el("div", { class: "card" },
      el("div", { class: "card-head" }, el("h3", {}, g.group), countEl(counted.filter((t) => u.done[t.id]).length, counted.length)),
      list));
  }
  $("#groups").replaceChildren(...cards);
}

/** A neighbour's tile: their icon on a soft wash of their colour, or their initial if there's no icon
    (or it fails to load). */
function nbFace(n, bday) {
  const icon = neighbourIcon(n), face = el("span", { class: "nb-face" + (icon ? " has-icon" : ""), style: `--nb:${colourFor(n)}` }, n.charAt(0));
  if (icon) face.append(el("img", {
    src: icon, alt: "", width: 48, height: 48, decoding: "async", draggable: "false",
    onerror: (e) => { face.classList.remove("has-icon"); e.target.remove(); },
  }));
  if (bday) face.append(partyHat());
  return face;
}

/** A neighbour: tap to mark them visited. The moon in the corner skips them for today, like a task. */
function drawNeighbours(u) {
  const shown = NEIGHBOURS.filter((n) => state.edit || !u.hidden["nb:" + n]);
  $("#nb-grid").replaceChildren(...shown.map((n) => {
    const key = "nb:" + n, hidden = !!u.hidden[key];
    const done = !hidden && !!u.nb[n], skipped = !hidden && isSkipped(u, key);
    const bday = !hidden && isBirthday(n, u.day);
    const tile = el("button", {
      class: "nb" + (done ? " done" : "") + (hidden ? " is-hidden" : "") + (skipped ? " skipped" : "") + (bday ? " birthday" : ""),
      type: "button", "aria-pressed": done, "data-fk": "nb:" + n,
      "aria-label": n + (bday ? ", birthday today" : "") + (skipped ? " (not today)" : ""),
      title: state.edit ? (hidden ? "Show " : "Hide ") + n : bday ? `It's ${n}'s birthday today!` : n,
      onclick: () => {
        if (state.edit) { if (hidden) delete u.hidden[key]; else u.hidden[key] = true; delete u.nb[n]; }
        else if (u.nb[n]) delete u.nb[n]; else { u.nb[n] = true; setSkip(u, key, false); }
        commit();
        if (!state.edit && u.nb[n]) $(`[data-fk="nb:${CSS.escape(n)}"]`)?.classList.add("pop");
      },
    }, nbFace(n, bday),
       el("span", { class: "nb-name" }, n));
    const moon = !state.edit && !hidden && !done && el("button", {
      class: "icon-btn skip-btn nb-skip", type: "button", "aria-pressed": skipped, "data-fk": "skip:" + key,
      title: skipped ? "Put back on today's list" : "Not today",
      "aria-label": (skipped ? "Put back on today's list: " : "Not today: ") + n,
      onclick: () => { setSkip(u, key, !skipped); commit(); },
    }, moonIcon());
    const info = !state.edit && hasNeighbourInfo(n) && el("button", {
      class: "nb-info", type: "button", "aria-haspopup": "dialog", "data-fk": "nbinfo:" + n,
      title: "Gifts and Bond levels", "aria-label": "Info: " + n + "'s gifts and Bond levels",
      onclick: () => openNeighbour(n),
    }, infoIcon(), "Info");
    return el("div", { class: "nb-cell" }, tile, info, moon);
  }));
  const counted = NEIGHBOURS.filter((n) => !u.hidden["nb:" + n] && !isSkipped(u, "nb:" + n));
  setCount($("#nb-count"), counted.filter((n) => u.nb[n]).length, counted.length);
}

function drawCustom(u) {
  $("#custom-list").replaceChildren(...u.custom.map((c) => {
    const key = customKey(c.id);
    return taskRow({
      id: c.id, label: c.label, checked: !!u.customDone[c.id], skipped: isSkipped(u, key),
      onSkip: state.edit ? null : (on) => { setSkip(u, key, on); if (on) delete u.customDone[c.id]; commit(); },
      onToggle: (on) => {
        if (on) u.customDone[c.id] = true; else delete u.customDone[c.id];
        setSkip(u, key, false);
        const finished = commit(c.id);
        if (on && state.hideDone) undoToast(finished ? "All done for today" : `Ticked ${c.label}`, () => { delete u.customDone[c.id]; commit(); });
      },
      onEditTap: () => toast("Tap × to delete a task of your own"),
      editControl: el("button", {
        class: "icon-btn", type: "button", title: "Delete", "aria-label": "Delete " + c.label,
        onclick: () => {
          // Put it back where it was, ticked or not, if the delete was a mis-tap.
          const i = u.custom.findIndex((x) => x.id === c.id), wasDone = !!u.customDone[c.id];
          u.custom.splice(i, 1); delete u.customDone[c.id]; commit();
          undoToast(`Deleted ${c.label}`, () => {
            u.custom.splice(Math.min(i, u.custom.length), 0, c);
            if (wasDone) u.customDone[c.id] = true;
            commit();
          });
        },
      }, "×"),
    });
  }));
}

/** The progress card follows the view: today's ring on Daily, a bar for each category on the Omnidex. */
let shownMode = "";
function drawProgress(u) {
  const day = totals(u);
  shownComplete = day.total > 0 && day.done === day.total; // commit() compares against today's list, whichever view is showing
  setFestive(day.total > 0 && day.done >= day.total); // a finished day keeps a livelier sky until the reset
  const dex = state.view === "dex";
  const t = dex ? drawDexBars(u) : day;
  const left = t.total - t.done, frac = t.total ? t.done / t.total : 0;
  const complete = t.total > 0 && left <= 0;
  const n = (x) => x.toLocaleString("en");
  if (!dex) { // the ring is today's list only, so it never swings through the Omnidex's numbers
    $("#done-count").textContent = t.done;
    $("#total-count").textContent = "/" + t.total;
    $("#ring-fg").style.strokeDashoffset = String(RING * (1 - frac));
    $("#ring-pct").textContent = Math.round(frac * 100) + "%";
  }
  $(".progress-title").textContent = dex ? "Omnidex progress" : "Today's progress";
  $("#progress-sub").textContent = dex
    ? (complete ? `All ${n(t.total)} found` : `${n(t.done)} of ${n(t.total)} found`)
    : !t.total ? "Nothing on your list today"
    : complete ? `All ${t.total} done today`
    : `${t.done} of ${t.total} done, ${left} to go`;
  const card = $(".progress-card");
  card.classList.toggle("complete", complete);
  card.classList.toggle("dex-mode", dex);
  card.classList.toggle("milestone", !dex && !!milestoneToday(u)); // a gold ring for the day
  $("#streak-line").textContent = streakText(u);
  $("#streak-line").hidden = dex;
  $("#dex-bars").hidden = !dex;
  $("#all-done").hidden = dex || !complete;
  // Switching view swaps what the card shows: fade the words in rather than snapping.
  const mode = dex ? "dex" : "daily";
  if (shownMode && mode !== shownMode && !reduceMotion()) {
    for (const node of [card.querySelector(".progress-text"), $("#dex-bars"), card.querySelector(".ring-wrap")]) {
      node.classList.remove("list-in"); void node.offsetWidth; node.classList.add("list-in");
    }
  }
  shownMode = mode;
}

/** One bar per Omnidex category (made once and updated, so the bars glide); returns the overall count.
 *  Tapping a bar opens that category: on phones the bars stand in for the category buttons. */
function drawDexBars(u) {
  const box = $("#dex-bars");
  if (!box.children.length) {
    box.append(...OMNIDEX.map((c) => el("button", {
      class: "dex-bar", type: "button", dataset: { cat: c.id }, "data-fk": "bar:" + c.id, onclick: () => switchCategory(c.id),
    },
      el("span", { class: "dex-bar-label" }, c.label),
      el("span", { class: "dex-bar-count" }),
      el("span", { class: "dex-bar-track", "aria-hidden": "true" }, el("span", { class: "dex-bar-fill" })))));
  }
  let done = 0, total = 0;
  for (const c of OMNIDEX) {
    const have = haveOf(u, c.id), all = NAMES[c.id], n = all.filter((name) => have[name]).length;
    done += n; total += all.length;
    const bar = box.querySelector(`[data-cat="${c.id}"]`);
    bar.querySelector(".dex-bar-count").textContent = `${n.toLocaleString("en")}/${all.length.toLocaleString("en")}`;
    bar.querySelector(".dex-bar-fill").style.width = (all.length ? (n / all.length) * 100 : 0) + "%";
    bar.classList.toggle("current", c.id === state.dexTab);
    bar.setAttribute("aria-pressed", c.id === state.dexTab);
    bar.classList.toggle("full", n === all.length);
  }
  return { done, total };
}

function drawDaily() {
  const u = state.user;
  document.body.classList.toggle("hide-done", state.hideDone);
  document.body.classList.toggle("edit-mode", state.edit);
  $("#edit-tip").hidden = !!u.seen?.editTip || state.edit || finishedADay(u); // the list is no longer new to them
  $("#toggle-done").setAttribute("aria-pressed", state.hideDone);
  $("#toggle-edit").setAttribute("aria-pressed", state.edit);
  $("#toggle-edit").textContent = state.edit ? "Done editing" : "Edit list";
  $("#edit-bar").hidden = !(state.edit && state.view === "daily");
  $("#nb-sub").replaceChildren(...(state.edit
    ? ["Tap a neighbour to hide them (say, one you haven't met yet), and tap again to bring them back. Hidden neighbours don't count toward your total."]
    : ["Chat or give a gift once a day each. Tap someone once you've visited them, or their moon if you can't today. ",
      el("b", {}, "Info"), " shows the gifts they love and what each Bond level unlocks."]));
  drawGroups(u);
  drawNeighbours(u);
  drawCustom(u);
  drawProgress(u);
}

export function initDaily() {
  onCatch(() => {
    const u = state.user, task = TASKS.flatMap((g) => g.items).find((t) => t.id === "stars");
    if (!u || !task || !isActive(task, u.day) || u.hidden.stars || u.done.stars) return { ticked: false };
    u.done.stars = true;
    setSkip(u, "stars", false);
    return { ticked: true, finished: commit("stars") };
  });
  $("#toggle-done").addEventListener("click", () => {
    state.hideDone = !state.hideDone;
    store.set(KEYS.hideDone, state.hideDone);
    render();
  });
  $("#toggle-edit").addEventListener("click", () => { state.edit = !state.edit; render(); });
  $("#edit-done").addEventListener("click", () => {
    state.edit = false;
    render();
    $("#toggle-edit").focus({ preventScroll: true });
  });

  // The one-time tip on the long daily list.
  const closeTip = (edit) => {
    markSeen(state.user, "editTip");
    saveUser();
    if (edit) state.edit = true;
    render();
    $("#toggle-edit").focus({ preventScroll: true });
  };
  $("#tip-edit").addEventListener("click", () => closeTip(true));
  $("#tip-dismiss").addEventListener("click", () => closeTip(false));

  $("#custom-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const label = $("#custom-input").value.trim();
    if (!label) return;
    state.user.custom.push({ id: "c" + Date.now().toString(36), label: label.slice(0, 80) });
    $("#custom-input").value = "";
    commit();
  });

  addRenderer(drawDaily);
  addRenderer(placeCards); // after the cards are drawn
}
