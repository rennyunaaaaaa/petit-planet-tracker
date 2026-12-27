// The sky header: stars that blink at random, the odd shooting star, the season (snow, falling leaves,
// cherry petals or fireflies), and planets that drift slowly around the empty part of the sky, never
// over the title or the clock. It rests when scrolled out
// of view and holds still when the Motion setting is Reduced.
import { $, reduceMotion } from "./dom.js";
import { state, addRenderer } from "./state.js";

let shower = () => {}, festive = false, retune = () => {};
/** The day was just finished: a heavy meteor shower, led by one big bright star (nothing while the sky is still). */
export const meteorShower = () => shower();
/** Once the day is done the sky stays livelier, with shooting stars every few seconds instead of now and then. */
export function setFestive(on) { festive = !!on; }

/** The season where the visitor is, from the date and (for the hemisphere) their time zone.
    Months follow the weather calendar: Dec to Feb is winter up north. `?season=summer` previews one. */
export function currentSeason(date = new Date()) {
  const asked = new URLSearchParams(location.search).get("season");
  if (["spring", "summer", "autumn", "winter"].includes(asked)) return asked;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  const south = /^(Australia|Antarctica)\/|^Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea|Efate)|^America\/(Sao_Paulo|Argentina|Santiago|Montevideo|Asuncion|La_Paz|Lima)|^Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone|Maseru|Mbabane|Blantyre|Lubumbashi)|^Indian\/(Mauritius|Reunion|Antananarivo)/.test(tz);
  const m = (date.getMonth() + (south ? 6 : 0)) % 12;
  return ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"][m];
}

/** Once a season is picked in the Omnidex's Out now, the sky shows the planet's season (snow in its
    Winter, petals in its Spring, fireflies in its Summer) instead of the one where the visitor is.
    A `?season=` preview still wins. */
export function syncSkySeason() {
  const picked = String(state.user?.now?.season || "").toLowerCase();
  const asked = new URLSearchParams(location.search).get("season");
  retune(!asked && ["spring", "summer", "winter"].includes(picked) ? picked : currentSeason());
}
export const followPlanetSeason = () => addRenderer(syncSkySeason); // on sign-in, switching user and imports

export function startSky() {
  const sky = $(".sky"), c = $("#stars"), ctx = c.getContext("2d");
  let reduce = reduceMotion(), visible = true;
  let w = 0, h = 0, stars = [], blinks = [], shots = [], nextShoot = 0;
  let free = { x0: 0, x1: 0, y0: 0, y1: 0 };
  // Each body wanders inside the empty part of the sky on slow, never-quite-repeating loops.
  const bodies = [
    { el: $(".planet"), fx: 1 / 83, fy: 1 / 37, px: 0.6, py: 1.9, band: [0, .62], spin: 4 },
    { el: $(".moon"), fx: 1 / 97, fy: 1 / 53, px: 3.6, py: 0.2, band: [.55, 1.18], spin: 3 },
    { el: $(".mini-a"), fx: 1 / 61, fy: 1 / 29, px: 2.2, py: 4.1, band: [0, .45], spin: 0 },
    { el: $(".mini-b"), fx: 1 / 71, fy: 1 / 43, px: 5.1, py: 2.7, band: [.3, .8], spin: 0 },
  ].filter((b) => b.el);
  const wisp = $(".wisp");
  const t0 = Math.random() * 1000; // a different sky each visit
  let season = currentSeason();
  let bits = []; // the season's snowflakes, leaves, petals or fireflies

  /** Boxes of the title, clock and text (relative to the sky), so planets stay clear of anything you read. */
  function textBoxes() {
    const box = sky.getBoundingClientRect(), out = [];
    for (const n of $(".sky-inner").children) {
      if (n.hidden || !n.offsetParent) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const q of [r.getBoundingClientRect(), n.matches(".reset") ? n.getBoundingClientRect() : null]) {
        if (q && q.width) out.push({ top: q.top - box.top, bottom: q.bottom - box.top, right: q.right - box.left });
      }
    }
    return out;
  }
  function layout() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = sky.clientWidth; h = sky.clientHeight;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    stars = Array.from({ length: Math.round(w * h / 2600) }, () => ({
      x: rnd() * w, y: rnd() * h, r: rnd() * 1.4 + .3,
      a: .35 + rnd() * .5, p: rnd() * Math.PI * 2, s: .15 + rnd() * .35, big: rnd() < .06,
    }));
    blinks = [];
    fitBits();
    const top = $(".topbar").getBoundingClientRect().bottom; // the topbar floats (fixed); the sky starts at the top of the page
    free = { x0: 0, x1: w - 12, y0: Math.max(12, top + 6), y1: h - 44 };
    const texts = textBoxes(), fh = free.y1 - free.y0;
    for (const b of bodies) {
      const r = b.el.getBoundingClientRect();
      b.w = r.width; b.h = r.height; b.on = r.width > 0;
      // Only text at this body's height pushes it right.
      let yTop = free.y0 + fh * b.band[0], yBot = Math.min(h + b.h * .4, free.y0 + fh * b.band[1]);
      // A short sky can't fit the band: let the body use the whole free height instead.
      if (yBot - yTop < b.h) { yTop = free.y0; yBot = Math.max(free.y0 + b.h, b.band[1] > 1 ? h + b.h * .4 : free.y1); }
      b.y0 = yTop; b.y1 = Math.max(yTop, yBot - b.h);
      b.x0 = Math.max(16, ...texts.filter((q) => q.bottom > yTop && q.top < yBot).map((q) => q.right + 28));
      // No room beside the text at this height: fade the body out rather than cover words.
      b.room = free.x1 - b.x0 >= b.w;
      b.el.style.opacity = b.room ? "" : "0";
    }
    if (wisp) { const r = wisp.getBoundingClientRect(); wisp._w = r.width; }
  }

  function drawStar(st, alpha, grow) {
    ctx.globalAlpha = Math.min(1, Math.max(0, alpha));
    ctx.fillStyle = st.big ? "#fff3c4" : "#ffffff";
    if (st.big || grow > 1.4) {
      const r = st.r * (st.big ? 3.2 : 2.4) * grow;
      ctx.beginPath();
      ctx.moveTo(st.x, st.y - r); ctx.quadraticCurveTo(st.x, st.y, st.x + r, st.y);
      ctx.quadraticCurveTo(st.x, st.y, st.x, st.y + r); ctx.quadraticCurveTo(st.x, st.y, st.x - r, st.y);
      ctx.quadraticCurveTo(st.x, st.y, st.x, st.y - r); ctx.fill();
    } else { ctx.beginPath(); ctx.arc(st.x, st.y, st.r * grow, 0, Math.PI * 2); ctx.fill(); }
  }
  const newShot = (start, dir = Math.random() < .5 ? -1 : 1) => ({
    x: w * (.15 + Math.random() * .7), y: h * (.05 + Math.random() * .3),
    dx: dir * (220 + Math.random() * 160), dy: 90 + Math.random() * 70, start, dur: 900 + Math.random() * 400,
  });
  // The big one: starts near one edge, crosses most of the sky slowly, with a long golden tail.
  const heavyShot = (start, dir) => ({
    x: w * (dir > 0 ? .08 : .92), y: h * (.06 + Math.random() * .1),
    dx: dir * w * (.6 + Math.random() * .15), dy: h * (.35 + Math.random() * .15), start, dur: 1900, heavy: true,
  });
  // A shower: the big star first, then a stream of ordinary ones all heading the same way.
  shower = () => {
    if (!running) return;
    const now = performance.now(), dir = Math.random() < .5 ? -1 : 1;
    shots.push(heavyShot(now, dir));
    for (let i = 0; i < 14; i++) shots.push(newShot(now + 250 + i * 170 + Math.random() * 140, dir));
  };
  // A calm sky sends one now and then; a finished day's sky every few seconds, sometimes two at once.
  const gap = () => festive ? 1200 + Math.random() * 2600 : 9000 + Math.random() * 14000;
  function drawShooting(now) {
    if (festive && nextShoot - now > 4000 && Number.isFinite(nextShoot)) nextShoot = now + gap(); // just turned festive
    if (shots.length < (festive ? 2 : 1) && now >= nextShoot) { shots.push(newShot(now)); nextShoot = now + (festive ? gap() : Infinity); }
    shots = shots.filter((s) => {
      const p = (now - s.start) / s.dur;
      if (p >= 1) { if (!festive || !Number.isFinite(nextShoot)) nextShoot = now + gap(); return false; }
      if (p > 0) drawShot(s, p);
      return true;
    });
  }
  function drawShot(shooting, p) {
    const big = shooting.heavy;
    const e = 1 - Math.pow(1 - p, 2), x = shooting.x + shooting.dx * e, y = shooting.y + shooting.dy * e;
    const tail = big ? .38 : .22, tx = x - shooting.dx * tail, ty = y - shooting.dy * tail;
    const fade = Math.sin(Math.PI * p);
    const g = ctx.createLinearGradient(tx, ty, x, y);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, big ? `rgba(255,226,140,${fade})` : `rgba(255,248,220,${.9 * fade})`);
    ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = big ? 3.4 : 1.6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
    if (big) { // a soft glow round the head
      const halo = ctx.createRadialGradient(x, y, 0, x, y, 14);
      halo.addColorStop(0, `rgba(255,240,190,${.75 * fade})`); halo.addColorStop(1, "rgba(255,240,190,0)");
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = `rgba(255,255,255,${fade})`; ctx.beginPath(); ctx.arc(x, y, big ? 3 : 1.6, 0, Math.PI * 2); ctx.fill();
  }
  function placeBodies(t) {
    for (const b of bodies) {
      if (!b.on || !b.room) continue;
      const span = Math.max(0, free.x1 - b.x0 - b.w), half = span / 2;
      const cx = b.x0 + b.w / 2 + half + half * Math.sin(t * b.fx * 2 * Math.PI + b.px);
      const y0 = b.y0, y1 = b.y1;
      const ty = (y0 + y1) / 2 + (y1 - y0) / 2 * Math.sin(t * b.fy * 2 * Math.PI + b.py);
      const rot = b.spin * Math.sin(t / 9 + b.px);
      b.el.style.transform = `translate3d(${(cx - b.w / 2).toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`;
    }
    if (wisp && wisp._w) {
      const span = w + wisp._w, x = ((t * 9) % span) - wisp._w;
      const y = h * .42 + 6 * Math.sin(t / 7);
      wisp.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }

  // Seasons: a light scatter drifting through the sky, never so many that it gets busy.
  const LEAF = ["#e8833a", "#d9572b", "#f0b340", "#b8562a"], PETAL = ["#ffd3e2", "#ffc1d6", "#fff0f5"];
  function newBit(anywhere) {
    const r = Math.random;
    const b = { x: r() * w, y: anywhere ? r() * h : -12, ph: r() * Math.PI * 2, sw: .4 + r() * .8 };
    if (season === "winter") Object.assign(b, { size: 3 + r() * 3.5, vy: 16 + r() * 20, a: .6 + r() * .35, rot: r() * 1.05, spin: (r() - .5) * .8 });
    else if (season === "autumn") Object.assign(b, { size: 7.5 + r() * 4, vy: 18 + r() * 14, rot: r() * 6.3, spin: (r() - .5) * 2.4, color: LEAF[Math.floor(r() * LEAF.length)] });
    else if (season === "spring") Object.assign(b, { size: 4 + r() * 2.5, vy: 12 + r() * 10, rot: r() * 6.3, spin: (r() - .5) * 3, color: PETAL[Math.floor(r() * PETAL.length)] });
    else Object.assign(b, { y: h * (.35 + r() * .6), vx: (r() - .5) * 10, vy: (r() - .5) * 6, size: 1.6 + r() * 1, blink: .5 + r() * .7 });
    return b;
  }
  // Resizes keep the bits already falling and only add or drop a few, so nothing jumps.
  function fitBits() {
    const per = { winter: 9000, autumn: 13000, spring: 13000, summer: 16000 }[season];
    const n = Math.max(6, Math.min(season === "winter" ? 48 : 32, Math.round(w * h / per)));
    bits = bits.slice(0, n);
    while (bits.length < n) bits.push(newBit(true));
  }
  function moveBits(dt, t) {
    const s = dt / 1000;
    for (let i = 0; i < bits.length; i++) {
      const b = bits[i];
      if (season === "summer") { // fireflies wander and turn now and then
        if (Math.random() < s * .4) { b.vx = (Math.random() - .5) * 10; b.vy = (Math.random() - .5) * 6; }
        b.x += b.vx * s; b.y += b.vy * s;
        if (b.x < -10 || b.x > w + 10 || b.y < h * .25 || b.y > h + 4) bits[i] = newBit(true);
        continue;
      }
      b.y += b.vy * s;
      b.x += Math.sin(t * b.sw + b.ph) * (season === "winter" ? 8 : 22) * s + 4 * s; // sway, and a faint breeze
      if (b.rot !== undefined) b.rot += b.spin * s;
      if (b.y > h + 12 || b.x > w + 14) bits[i] = newBit(false);
    }
  }
  function drawBits(t) {
    for (const b of bits) {
      if (season === "winter") {
        // A snowflake: six arms, each with a pair of little branches, turning slowly as it falls.
        const L = b.size;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
        ctx.globalAlpha = b.a; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = L > 5 ? 1.2 : 1; ctx.lineCap = "round";
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          ctx.moveTo(0, 0); ctx.lineTo(0, -L);
          ctx.moveTo(0, -L * .55); ctx.lineTo(L * .3, -L * .8);
          ctx.moveTo(0, -L * .55); ctx.lineTo(-L * .3, -L * .8);
          ctx.rotate(Math.PI / 3);
        }
        ctx.stroke(); ctx.restore();
      } else if (season === "summer") {
        const k = .5 + .5 * Math.sin(t * b.blink * 2.4 + b.ph), r = b.size * 5;
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
        g.addColorStop(0, `rgba(236,255,140,${.55 * k})`); g.addColorStop(1, "rgba(236,255,140,0)");
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(250,255,200,${.35 + .65 * k})`; ctx.beginPath(); ctx.arc(b.x, b.y, b.size * .7, 0, Math.PI * 2); ctx.fill();
      } else { // a leaf or a petal, tumbling: squashing it sideways reads as turning over
        const flip = Math.cos(t * b.sw * 1.7 + b.ph);
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot); ctx.scale(.25 + .75 * Math.abs(flip), 1);
        ctx.globalAlpha = .9; ctx.fillStyle = b.color; ctx.beginPath();
        const L = b.size;
        if (season === "autumn") { // pointed both ends, with a vein
          ctx.moveTo(0, -L); ctx.quadraticCurveTo(L * .9, 0, 0, L); ctx.quadraticCurveTo(-L * .9, 0, 0, -L); ctx.fill();
          ctx.strokeStyle = "rgba(90,40,10,.35)"; ctx.lineWidth = .6; ctx.beginPath(); ctx.moveTo(0, -L * .8); ctx.lineTo(0, L * 1.15); ctx.stroke();
        } else { // a cherry petal: round, with a notch at the tip
          ctx.moveTo(0, L); ctx.bezierCurveTo(L * 1.1, L * .4, L * .8, -L, L * .2, -L * .8);
          ctx.lineTo(0, -L * .5); ctx.lineTo(-L * .2, -L * .8);
          ctx.bezierCurveTo(-L * .8, -L, -L * 1.1, L * .4, 0, L); ctx.fill();
        }
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  let running = false, last = 0;
  function frame(now) {
    if (!running) return;
    const dt = Math.min(100, now - (last || now)); last = now;
    const t = t0 + now / 1000;
    ctx.clearRect(0, 0, w, h);
    // About one blink a second for every hundred stars.
    if (Math.random() < dt / 1000 * stars.length / 100) {
      const st = stars[Math.floor(Math.random() * stars.length)];
      if (!blinks.some((b) => b.st === st)) blinks.push({ st, start: now, dur: 500 + Math.random() * 700, dim: Math.random() < .3 });
    }
    const active = new Map();
    blinks = blinks.filter((b) => {
      const p = (now - b.start) / b.dur;
      if (p >= 1) return false;
      active.set(b.st, { k: Math.sin(Math.PI * p), dim: b.dim });
      return true;
    });
    for (const st of stars) {
      const shimmer = .06 * Math.sin(st.p + t * st.s); // barely there, so stars mostly hold still
      const b = active.get(st);
      if (!b) drawStar(st, st.a + shimmer, 1);
      else if (b.dim) drawStar(st, (st.a + shimmer) * (1 - .9 * b.k), 1);
      else drawStar(st, st.a + (1 - st.a) * b.k, 1 + .9 * b.k);
    }
    drawShooting(now);
    moveBits(dt, t); drawBits(t);
    placeBodies(t);
    requestAnimationFrame(frame);
  }
  function drawStill() {
    ctx.clearRect(0, 0, w, h);
    for (const st of stars) drawStar(st, st.a, 1);
    drawBits(t0 + performance.now() / 1000); // the season stays, held still
    placeBodies(t0 + performance.now() / 1000); // freeze where they are, so switching motion back on doesn't jump
  }
  function start() { if (running || reduce || !visible) return; running = true; last = 0; nextShoot = performance.now() + 4000 + Math.random() * 6000; requestAnimationFrame(frame); }
  function stop() { running = false; }

  retune = (s) => {
    if (s === season) return;
    season = s; bits = []; fitBits(); // a fresh scatter, spread through the sky rather than all starting at the top
    if (reduce) drawStill();
  };
  layout();
  if (reduce) drawStill(); else start();
  // Re-measure when the sky resizes, the title or clock moves (the clock moves to the sidebar on wide
  // screens), or the profile button appears.
  const ro = new ResizeObserver(() => { layout(); if (reduce) drawStill(); });
  for (const n of [sky, $(".sky-inner"), $(".topbar")]) ro.observe(n);
  // Rest when the sky is scrolled out of view.
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(sky);
  // The Motion setting can change at any time: follow html[data-motion].
  new MutationObserver(() => {
    if (reduce === reduceMotion()) return;
    reduce = reduceMotion();
    if (reduce) { stop(); drawStill(); } else start();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
}
