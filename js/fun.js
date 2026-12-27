// Small surprises: neighbours' birthdays, a shooting star to catch after tapping the planet five times,
// a sunrise across the sky at the daily reset, and streak milestones. None of them move when the
// Motion setting is Reduced.
import { NEIGHBOUR_INFO } from "../data/neighbours.js";
import { $, el, reduceMotion } from "./dom.js";
import { streak, totals } from "./user.js";
import { toast } from "./ui.js";

// ---------- Birthdays ----------
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Whether it's this neighbour's birthday on a game day ("2026-02-22"); birthdays are written "Feb 22". */
export function isBirthday(name, day) {
  const b = NEIGHBOUR_INFO[name]?.birthday;
  if (!b || !day) return false;
  const [, m, d] = day.split("-").map(Number);
  return b === `${MONTHS[m - 1]} ${d}`;
}

/** A little party hat, worn at an angle on the tile's corner. */
export const partyHat = () => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 28"); svg.setAttribute("class", "nb-hat"); svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = '<path d="M12 4 21 25H3z" fill="#f08bb0"/><path d="M8.6 12h6.8M6.4 17.5h11.2M4.4 22.5h15.2" stroke="#fff3c4" stroke-width="2.2"/>'
    + '<path d="M3 25h18" stroke="#c9568a" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="3.6" r="3.2" fill="#f6d77a"/>';
  return svg;
};

// ---------- Streak milestones ----------
const MILESTONES = [7, 30, 50, 100, 200, 365];
/** Today finished a milestone streak (7, 30, 50, 100, 200, 365, then every 100 days): its length, or 0. */
export function milestoneToday(u) {
  const t = totals(u);
  if (!(t.total > 0 && t.done >= t.total)) return 0;
  const days = streak(u);
  return MILESTONES.includes(days) || (days > 365 && days % 100 === 0) ? days : 0;
}

// ---------- The planet's shooting star ----------
// Five quick taps on the planet: it spins, and a slow golden star crosses the sky to be caught.
// Catching it ticks Collect Shooting Stars, if that's still to do today.
let catchStar = null; // ticks the stars task and returns { ticked, finished }; set by daily.js
export const onCatch = (fn) => { catchStar = fn; };

function launchStar() {
  const sky = $(".sky");
  if (!sky || sky.querySelector(".sky-catch")) return;
  const btn = el("button", { class: "sky-catch", type: "button", "aria-label": "Catch the shooting star", title: "Catch it!" },
    el("span", { class: "sky-catch-star", "aria-hidden": "true" }, "★"));
  const w = sky.clientWidth, h = sky.clientHeight, dir = Math.random() < .5 ? 1 : -1;
  const x0 = dir > 0 ? w * .08 : w * .92 - 44, x1 = dir > 0 ? w * .92 - 44 : w * .08;
  const y0 = Math.max(70, h * .18), y1 = Math.min(h - 70, y0 + h * .35);
  let done = false;
  const finish = (caught) => {
    if (done) return;
    done = true;
    if (caught) {
      btn.classList.add("caught");
      const { ticked, finished } = catchStar?.() || {};
      if (!finished) toast(ticked ? "Nice catch! Collect Shooting Stars is ticked" : "Nice catch!"); // a finished day has its own toast
      setTimeout(() => btn.remove(), 450);
    } else btn.remove();
  };
  btn.addEventListener("click", () => finish(true));
  sky.append(btn);
  if (reduceMotion()) { // held still in the middle of the sky for a while instead of flying
    btn.style.transform = `translate(${(w / 2 - 22).toFixed(0)}px, ${(y0 + 20).toFixed(0)}px)`;
    setTimeout(() => finish(false), 8000);
    return;
  }
  // Slow enough to catch: about four and a half seconds across, wobbling a little.
  const frames = Array.from({ length: 9 }, (_, i) => {
    const p = i / 8, x = x0 + (x1 - x0) * p, y = y0 + (y1 - y0) * p + Math.sin(p * Math.PI * 3) * 10;
    return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`, opacity: p === 0 || p === 1 ? 0 : 1 };
  });
  btn.animate(frames, { duration: 4500, easing: "linear" }).finished.then(() => finish(false), () => {});
}

function wirePlanet() {
  const planet = $(".planet");
  if (!planet) return;
  let taps = [];
  planet.addEventListener("pointerdown", () => {
    const now = Date.now();
    taps = taps.filter((t) => now - t < 2000).concat(now);
    planet.classList.remove("boop"); void planet.getBoundingClientRect(); planet.classList.add("boop");
    if (taps.length < 5) return;
    taps = [];
    planet.classList.remove("boop");
    if (!reduceMotion()) {
      planet.classList.add("spin");
      setTimeout(() => planet.classList.remove("spin"), 1100);
    }
    setTimeout(launchStar, reduceMotion() ? 0 : 700);
  });
}

// ---------- Sunrise at the reset ----------
/** The day just reset with the page open: a warm glow rises through the sky. */
export function sunrise() {
  const sky = $(".sky");
  if (!sky || reduceMotion()) return;
  sky.classList.remove("sunrise"); void sky.offsetWidth; sky.classList.add("sunrise");
  setTimeout(() => sky.classList.remove("sunrise"), 4200);
}

export function initFun() {
  wirePlanet();
}
