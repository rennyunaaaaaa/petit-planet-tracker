// The sky header: stars that blink at random, the odd shooting star, and planets that drift slowly
// around the empty part of the sky, never over the title or the clock. It rests when scrolled out
// of view and holds still when the Motion setting is Reduced.
import { $, reduceMotion } from "./dom.js";

let burst = () => {};
/** Send `n` shooting stars across the sky over about a second (does nothing while the sky is still). */
export const shootingStars = (n) => burst(n);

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
  // A celebration: a handful of stars, all heading the same way, a little apart.
  burst = (n) => {
    if (!running) return;
    const now = performance.now(), dir = Math.random() < .5 ? -1 : 1;
    for (let i = 0; i < n; i++) shots.push(newShot(now + i * 180 + Math.random() * 120, dir));
  };
  function drawShooting(now) {
    if (!shots.length && now >= nextShoot) shots.push(newShot(now));
    shots = shots.filter((s) => {
      const p = (now - s.start) / s.dur;
      if (p >= 1) { nextShoot = now + 9000 + Math.random() * 14000; return false; }
      if (p > 0) drawShot(s, p);
      return true;
    });
  }
  function drawShot(shooting, p) {
    const e = 1 - Math.pow(1 - p, 2), x = shooting.x + shooting.dx * e, y = shooting.y + shooting.dy * e;
    const tail = .22, tx = x - shooting.dx * tail, ty = y - shooting.dy * tail;
    const fade = Math.sin(Math.PI * p);
    const g = ctx.createLinearGradient(tx, ty, x, y);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, `rgba(255,248,220,${.9 * fade})`);
    ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${fade})`; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill();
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
    placeBodies(t);
    requestAnimationFrame(frame);
  }
  function drawStill() {
    ctx.clearRect(0, 0, w, h);
    for (const st of stars) drawStar(st, st.a, 1);
    placeBodies(t0 + performance.now() / 1000); // freeze where they are, so switching motion back on doesn't jump
  }
  function start() { if (running || reduce || !visible) return; running = true; last = 0; nextShoot = performance.now() + 4000 + Math.random() * 6000; requestAnimationFrame(frame); }
  function stop() { running = false; }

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
