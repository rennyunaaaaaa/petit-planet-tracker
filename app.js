(() => {
  "use strict";

  // ---------- Daily reset: 06:00 GMT+8 (= 22:00 UTC) ----------
  const HOUR = 3600e3, DAY = 24 * HOUR;
  const RESET_SHIFT = 2 * HOUR; // GMT+8 offset (8h) minus reset hour (6h)

  /** The "game day" a timestamp belongs to, as YYYY-MM-DD (changes at 06:00 GMT+8). */
  const dayKey = (t = Date.now()) => new Date(t + RESET_SHIFT).toISOString().slice(0, 10);
  /** Timestamp of the next 06:00 GMT+8. */
  const nextReset = (t = Date.now()) => (Math.floor((t + RESET_SHIFT) / DAY) + 1) * DAY - RESET_SHIFT;
  const prevDay = (key) => new Date(Date.parse(key + "T00:00:00Z") - DAY).toISOString().slice(0, 10);

  // ---------- Storage (localStorage, with in-memory fallback) ----------
  const mem = {};
  const store = {
    get(k) { try { const v = localStorage.getItem(k); return v == null ? null : JSON.parse(v); } catch { return mem[k] ?? null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { mem[k] = v; } },
  };
  const PREFIX = "pptracker:";
  const userKey = (id) => PREFIX + "user:" + id;
  const normalise = (name) => name.trim().replace(/\s+/g, " ").toLowerCase();

  const blankUser = (name) => ({
    v: 1, name, day: dayKey(), done: {}, nb: {}, customDone: {}, custom: [], hidden: {}, history: {}, dex: {},
  });

  function loadUser(name) {
    const id = normalise(name);
    let u = store.get(userKey(id));
    if (!u || typeof u !== "object") u = blankUser(name.trim());
    u = Object.assign(blankUser(u.name || name.trim()), u);
    migrateNames(u);
    rollDay(u);
    const users = store.get(PREFIX + "users") || [];
    if (!users.some((x) => normalise(x) === id)) { users.push(u.name); store.set(PREFIX + "users", users); }
    store.set(PREFIX + "last", u.name);
    return u;
  }
  /** Carry ticks and hidden flags over when a neighbour is renamed in tasks.js. */
  function migrateNames(u) {
    for (const [from, to] of Object.entries(window.PP_RENAMED || {})) {
      if (u.nb[from]) { u.nb[to] = true; delete u.nb[from]; }
      if (u.hidden["nb:" + from]) { u.hidden["nb:" + to] = true; delete u.hidden["nb:" + from]; }
    }
    for (const [from, to] of Object.entries(window.PP_CREATURES_RENAMED || {})) {
      if (u.dex[from]) { u.dex[to] = true; delete u.dex[from]; }
    }
  }
  const saveUser = () => state.user && store.set(userKey(normalise(state.user.name)), state.user);

  /** If the game day has changed since last save, log yesterday and clear daily checks. */
  function rollDay(u) {
    const today = dayKey();
    if (u.day === today) return false;
    if (u.day) {
      const t = totals(u, u.day);
      u.history[u.day] = { done: t.done, total: t.total };
    }
    // keep ~90 days of history
    const keys = Object.keys(u.history).sort();
    while (keys.length > 90) delete u.history[keys.shift()];
    u.day = today; u.done = {}; u.nb = {}; u.customDone = {};
    return true;
  }

  // ---------- Task helpers ----------
  const isActive = (task, day) => !task.until || day <= task.until;
  const visibleTasks = (u, day = u.day) =>
    window.PP_TASKS.flatMap((g) => g.items).filter((t) => isActive(t, day) && !u.hidden[t.id]);

  function totals(u, day = u.day) {
    const tasks = visibleTasks(u, day);
    const nbs = window.PP_NEIGHBOURS.filter((n) => !u.hidden["nb:" + n]);
    const total = tasks.length + nbs.length + u.custom.length;
    const done = tasks.filter((t) => u.done[t.id]).length
      + nbs.filter((n) => u.nb[n]).length
      + u.custom.filter((c) => u.customDone[c.id]).length;
    return { done, total };
  }

  function streak(u) {
    const full = (k) => { const h = k === u.day ? totals(u) : u.history[k]; return h && h.total > 0 && h.done >= h.total; };
    let k = full(u.day) ? u.day : prevDay(u.day), n = 0;
    while (full(k)) { n++; k = prevDay(k); }
    return n;
  }

  // ---------- DOM ----------
  const $ = (s) => document.querySelector(s);
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") n.className = v;
      else if (k === "dataset") Object.assign(n.dataset, v);
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null) n.append(kid);
    return n;
  };
  const CHECK_SVG = () => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.innerHTML = '<path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>';
    return s;
  };
  const PALETTE = ["#f2a3b4", "#79c7a6", "#f3b562", "#8fb4f0", "#b79be8", "#f08f6f", "#6fc0d0", "#e6c35c", "#9ccf7a", "#e89cc9"];
  const colourFor = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };

  const state = {
    user: null, edit: false, hideDone: store.get(PREFIX + "hideDone") === true,
    view: store.get(PREFIX + "view") === "dex" ? "dex" : "daily",
    dexFilter: "all", dexQuery: "", dexScan: null, scanning: false,
  };
  const ALL_CREATURES = window.PP_CREATURES.flatMap((g) => g.names);

  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2200);
  }

  // ---------- Render ----------
  function taskRow({ id, label, hint, until, checked, onToggle, editControl, hiddenTask }) {
    const input = el("input", { type: "checkbox", id: "t-" + id, "aria-label": label });
    input.checked = checked;
    const li = el("li", { class: "task" + (checked ? " done" : "") + (hiddenTask ? " hidden-task" : "") },
      el("label", { for: "t-" + id, class: "check", "aria-hidden": "true" }, CHECK_SVG()),
      input,
      el("div", { class: "task-text" },
        el("span", { class: "task-label" }, label, until ? el("span", { class: "season" }, "Seasonal") : null),
        hint ? el("span", { class: "task-hint" }, hint) : null),
      editControl || null,
    );
    const toggle = () => {
      if (state.edit && !onToggle.allowInEdit) return;
      onToggle(!li.classList.contains("done"));
    };
    li.addEventListener("click", (e) => { if (e.target.closest(".icon-btn")) return; e.preventDefault(); toggle(); });
    input.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); } });
    li.tabIndex = -1;
    return li;
  }

  function render() {
    const u = state.user;
    document.body.classList.toggle("hide-done", state.hideDone);
    document.body.classList.toggle("edit-mode", state.edit);
    $("#toggle-done").setAttribute("aria-pressed", state.hideDone);
    $("#toggle-edit").setAttribute("aria-pressed", state.edit);
    $("#toggle-edit").textContent = state.edit ? "Done editing" : "Edit list";

    for (const b of document.querySelectorAll(".tab")) {
      const on = b.dataset.view === state.view;
      b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1;
    }
    $("#view-daily").hidden = state.view !== "daily";
    $("#view-dex").hidden = state.view !== "dex";
    renderDex();

    $("#who").textContent = u.name;
    $("#avatar").textContent = u.name.charAt(0).toUpperCase();
    $("#avatar").style.background = `linear-gradient(145deg, ${colourFor(u.name)}, #3f8f86)`;

    // Built-in groups
    const groups = $("#groups"); groups.replaceChildren();
    for (const g of window.PP_TASKS) {
      const items = g.items.filter((t) => isActive(t, u.day) && (state.edit || !u.hidden[t.id]));
      if (!items.length) continue;
      const doneN = items.filter((t) => !u.hidden[t.id] && u.done[t.id]).length;
      const shownN = items.filter((t) => !u.hidden[t.id]).length;
      const list = el("ul", { class: "task-list" });
      for (const t of items) {
        const hidden = !!u.hidden[t.id];
        list.append(taskRow({
          id: t.id, label: t.label, hint: t.hint, until: t.until, checked: !hidden && !!u.done[t.id], hiddenTask: hidden,
          onToggle: (v) => { u.done[t.id] = v || undefined; if (!v) delete u.done[t.id]; commit(t.id); },
          editControl: state.edit ? el("button", {
            class: "icon-btn", type: "button", title: hidden ? "Show this task" : "Hide this task",
            "aria-label": (hidden ? "Show " : "Hide ") + t.label,
            onclick: () => { hidden ? delete u.hidden[t.id] : (u.hidden[t.id] = true); delete u.done[t.id]; commit(); },
          }, hidden ? "＋" : "－") : null,
        }));
      }
      groups.append(el("div", { class: "card" },
        el("div", { class: "card-head" },
          el("h3", {}, el("span", { class: "h-icon", "aria-hidden": "true" }, GROUP_ICONS[g.group] || "⭐"), g.group),
          el("span", { class: "badge" }, `${doneN}/${shownN}`)),
        list));
    }

    // Neighbours
    const nbGrid = $("#nb-grid"); nbGrid.replaceChildren();
    const nbs = window.PP_NEIGHBOURS.filter((n) => state.edit || !u.hidden["nb:" + n]);
    for (const n of nbs) {
      const hidden = !!u.hidden["nb:" + n];
      const done = !hidden && !!u.nb[n];
      nbGrid.append(el("button", {
        class: "nb" + (done ? " done" : ""), type: "button", "aria-pressed": done,
        style: hidden ? "opacity:.4" : null,
        title: state.edit ? (hidden ? "Show " : "Hide ") + n : n,
        onclick: () => {
          if (state.edit) { hidden ? delete u.hidden["nb:" + n] : (u.hidden["nb:" + n] = true); delete u.nb[n]; }
          else if (u.nb[n]) delete u.nb[n]; else u.nb[n] = true;
          commit();
        },
      }, el("span", { class: "nb-face", style: `background:${colourFor(n)}` }, n.charAt(0)),
         el("span", { class: "nb-name" }, n)));
    }
    const shownNb = window.PP_NEIGHBOURS.filter((n) => !u.hidden["nb:" + n]);
    $("#nb-count").textContent = `${shownNb.filter((n) => u.nb[n]).length}/${shownNb.length}`;

    // Custom tasks
    const cl = $("#custom-list"); cl.replaceChildren();
    for (const c of u.custom) {
      const fn = (v) => { if (v) u.customDone[c.id] = true; else delete u.customDone[c.id]; commit(c.id); };
      fn.allowInEdit = false;
      cl.append(taskRow({
        id: c.id, label: c.label, checked: !!u.customDone[c.id], onToggle: fn,
        editControl: el("button", {
          class: "icon-btn", type: "button", title: "Delete", "aria-label": "Delete " + c.label,
          onclick: () => { u.custom = u.custom.filter((x) => x.id !== c.id); delete u.customDone[c.id]; commit(); },
        }, "×"),
      }));
    }

    // Progress
    const t = totals(u);
    $("#done-count").textContent = t.done;
    $("#total-count").textContent = "/" + t.total;
    const frac = t.total ? t.done / t.total : 0;
    $("#ring-fg").style.strokeDashoffset = String(314.16 * (1 - frac));
    const s = streak(u);
    $("#streak-line").textContent = s > 0 ? `🔥 ${s}-day streak` : "Finish everything today to start a streak ✦";
    $("#all-done").hidden = !(t.total > 0 && t.done >= t.total);
  }

  // ---------- Omnidex ----------
  function setDex(name, have) {
    if (have) state.user.dex[name] = true; else delete state.user.dex[name];
  }

  function renderDex() {
    const u = state.user;
    const have = ALL_CREATURES.filter((n) => u.dex[n]).length;
    $("#dex-count").textContent = `${have}/${ALL_CREATURES.length}`;
    for (const b of document.querySelectorAll(".dex-filter .chip")) b.setAttribute("aria-pressed", b.dataset.filter === state.dexFilter);

    const q = window.PPDex.norm(state.dexQuery);
    const wrap = $("#dex-groups"); wrap.replaceChildren();
    let shownAny = false;
    for (const g of window.PP_CREATURES) {
      const gHave = g.names.filter((n) => u.dex[n]).length;
      const names = g.names.filter((n) =>
        (state.dexFilter === "all" || (state.dexFilter === "have") === !!u.dex[n]) &&
        (!q || window.PPDex.norm(n).includes(q)));
      if (!names.length) continue;
      shownAny = true;
      const grid = el("div", { class: "dex-grid" });
      for (const n of names) {
        const on = !!u.dex[n];
        grid.append(el("button", {
          class: "dex-item" + (on ? " done" : ""), type: "button", "aria-pressed": on,
          onclick: () => { setDex(n, !on); saveUser(); render(); },
        }, el("span", { class: "check", "aria-hidden": "true" }, CHECK_SVG()), el("span", { class: "dex-name" }, n)));
      }
      wrap.append(el("section", { class: "dex-group" },
        el("div", { class: "card-head" },
          el("h4", {}, el("span", { "aria-hidden": "true" }, g.icon + " "), g.group),
          el("span", { class: "badge" }, `${gHave}/${g.names.length}`)),
        grid));
    }
    if (!shownAny) wrap.append(el("p", { class: "muted small dex-empty" },
      state.dexFilter === "missing" && !q ? "🌟 You've found every creature!" : "No creatures match."));

    renderScanResult();
  }

  function renderScanResult() {
    const box = $("#dex-result"), r = state.dexScan;
    box.hidden = !r;
    if (!r) return;
    const u = state.user;
    const pending = r.maybe.filter((m) => !u.dex[m.name]);
    const parts = [];
    if (r.ticked.length) {
      parts.push(el("p", { class: "small" }, el("strong", {}, `✦ Ticked ${r.ticked.length} new creature${r.ticked.length === 1 ? "" : "s"}: `),
        r.ticked.join(", ")));
    }
    if (r.already) parts.push(el("p", { class: "small muted" }, `${r.already} creature${r.already === 1 ? " was" : "s were"} already ticked.`));
    if (pending.length) {
      parts.push(el("p", { class: "small" }, el("strong", {}, "Not sure about these — "), "tick any you really have:"),
        el("div", { class: "maybe-list" }, pending.map((m) => el("button", {
          class: "chip", type: "button", title: `Read as "${m.read}"`,
          onclick: () => { setDex(m.name, true); saveUser(); render(); },
        }, "＋ " + m.name))));
    }
    if (!r.ticked.length && !r.already && !pending.length) {
      parts.push(el("p", { class: "small" }, "No creature names could be read. Try full-size screenshots of the Creatures pages where the names are visible — undiscovered \"???\" entries can't be identified."));
    }
    if (r.failed) parts.push(el("p", { class: "small error" }, `${r.failed} image${r.failed === 1 ? "" : "s"} couldn't be read.`));
    parts.push(el("p", { class: "tiny muted" }, "Anything not listed here was left as it was — tick the rest yourself in the checklist below."));
    box.replaceChildren(...parts);
  }

  async function scanFiles(files) {
    if (!files.length || state.scanning) return;
    const status = $("#dex-status"), btn = $(".file-btn");
    state.scanning = true; btn.classList.add("busy"); status.hidden = false; status.classList.remove("error");
    try {
      const r = await window.PPDex.scanImages(files, ALL_CREATURES, (m) => { status.textContent = m; });
      const u = state.user;
      const ticked = r.sure.filter((n) => !u.dex[n]);
      const already = r.sure.length - ticked.length;
      ticked.forEach((n) => setDex(n, true));
      state.dexScan = { ticked, already, maybe: r.maybe, failed: r.failed };
      saveUser(); render();
      status.textContent = `Done — read ${files.length} screenshot${files.length === 1 ? "" : "s"}.`;
      if (ticked.length) toast(`📖 Ticked ${ticked.length} creature${ticked.length === 1 ? "" : "s"}`);
    } catch (err) {
      status.textContent = err.message || "Something went wrong while reading the screenshots.";
      status.classList.add("error");
    } finally {
      state.scanning = false; btn.classList.remove("busy");
    }
  }

  const GROUP_ICONS = { "Log in": "🌙", "Footprints & story": "🧭", "Farm & home": "🌱", "Shops & cooking": "🛍️" };

  let lastPop = null;
  function commit(popId) {
    const before = totals(state.user);
    saveUser();
    lastPop = popId;
    render();
    if (popId) {
      const row = document.getElementById("t-" + popId)?.closest(".task");
      if (row?.classList.contains("done")) row.classList.add("pop");
    }
    const after = totals(state.user);
    if (after.total && after.done === after.total && before.done !== after.done) toast("🌟 All done for today!");
  }

  // ---------- Views ----------
  function showGate() {
    state.user = null;
    $("#tracker").hidden = true; $("#gate").hidden = false;
    const known = $("#known-users"); known.replaceChildren();
    for (const name of store.get(PREFIX + "users") || []) {
      known.append(el("button", { class: "chip", type: "button", onclick: () => enter(name) }, name));
    }
    $("#username").value = "";
    setTimeout(() => $("#username").focus(), 50);
  }
  function enter(name) {
    if (!name || name.trim().length < 2) return;
    state.user = loadUser(name);
    saveUser();
    $("#gate").hidden = true; $("#tracker").hidden = false;
    state.edit = false; state.dexScan = null; $("#dex-status").hidden = true;
    render();
  }

  // ---------- Countdown & day rollover ----------
  const pad = (n) => String(n).padStart(2, "0");
  function tick() {
    const ms = Math.max(0, nextReset() - Date.now());
    const h = Math.floor(ms / HOUR), m = Math.floor((ms % HOUR) / 60e3), sec = Math.floor((ms % 60e3) / 1e3);
    $("#countdown").textContent = `${pad(h)}:${pad(m)}:${pad(sec)}`;
    if (state.user && rollDay(state.user)) { saveUser(); render(); toast("☀️ A new day — your list has been reset"); }
  }

  // ---------- Backup / move device ----------
  const encode = (obj) => btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
  const decode = (str) => JSON.parse(decodeURIComponent(escape(atob(str.trim()))));
  function openBackup() {
    $("#backup-code").value = encode({ app: "pptracker", user: state.user });
    $("#import-code").value = ""; $("#import-error").hidden = true;
    const d = $("#backup");
    if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
  }
  function doImport() {
    const err = $("#import-error");
    try {
      const data = decode($("#import-code").value);
      if (data.app !== "pptracker" || !data.user) throw new Error();
      const name = state.user.name;
      state.user = Object.assign(blankUser(name), data.user, { name });
      migrateNames(state.user); rollDay(state.user); saveUser(); render();
      $("#backup").close?.(); toast("✦ Progress imported");
    } catch { err.textContent = "That code doesn't look right — copy the whole thing and try again."; err.hidden = false; }
  }

  // ---------- Sky stars ----------
  function drawStars() {
    const c = $("#stars"), ctx = c.getContext("2d");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth, h = c.clientHeight;
    c.width = w * dpr; c.height = h * dpr; ctx.scale(dpr, dpr);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const stars = Array.from({ length: Math.round(w * h / 2600) }, () => ({
      x: rnd() * w, y: rnd() * h, r: rnd() * 1.4 + .3, p: rnd() * Math.PI * 2, s: rnd() * .8 + .4, big: rnd() < .06,
    }));
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame = (t) => {
      ctx.clearRect(0, 0, w, h);
      for (const st of stars) {
        const a = .45 + .55 * Math.sin(st.p + t / 1000 * st.s);
        ctx.globalAlpha = Math.max(.15, a);
        ctx.fillStyle = st.big ? "#fff3c4" : "#ffffff";
        if (st.big) {
          const r = st.r * 3.2;
          ctx.beginPath();
          ctx.moveTo(st.x, st.y - r); ctx.quadraticCurveTo(st.x, st.y, st.x + r, st.y);
          ctx.quadraticCurveTo(st.x, st.y, st.x, st.y + r); ctx.quadraticCurveTo(st.x, st.y, st.x - r, st.y);
          ctx.quadraticCurveTo(st.x, st.y, st.x, st.y - r); ctx.fill();
        } else { ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill(); }
      }
      if (!reduce) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  // ---------- Wire up ----------
  $("#gate-form").addEventListener("submit", (e) => { e.preventDefault(); enter($("#username").value); });
  $("#switch-user").addEventListener("click", () => { store.set(PREFIX + "last", null); showGate(); });
  $("#toggle-done").addEventListener("click", () => { state.hideDone = !state.hideDone; store.set(PREFIX + "hideDone", state.hideDone); render(); });
  $("#toggle-edit").addEventListener("click", () => { state.edit = !state.edit; render(); });
  $("#open-backup").addEventListener("click", openBackup);
  $("#copy-code").addEventListener("click", async () => {
    const ta = $("#backup-code");
    try { await navigator.clipboard.writeText(ta.value); } catch { ta.select(); document.execCommand?.("copy"); }
    toast("Code copied");
  });
  $("#do-import").addEventListener("click", doImport);
  for (const b of document.querySelectorAll(".tab")) {
    b.addEventListener("click", () => { state.view = b.dataset.view; store.set(PREFIX + "view", state.view); render(); });
  }
  $(".tabs").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    state.view = state.view === "daily" ? "dex" : "daily"; store.set(PREFIX + "view", state.view); render();
    $(`.tab[data-view="${state.view}"]`).focus();
  });
  $("#dex-files").addEventListener("change", (e) => { const f = [...e.target.files]; e.target.value = ""; scanFiles(f); });
  $("#dex-search").addEventListener("input", (e) => { state.dexQuery = e.target.value; renderDex(); });
  for (const b of document.querySelectorAll(".dex-filter .chip")) {
    b.addEventListener("click", () => { state.dexFilter = b.dataset.filter; renderDex(); });
  }
  $("#custom-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("#custom-input").value.trim();
    if (!v) return;
    state.user.custom.push({ id: "c" + Date.now().toString(36), label: v.slice(0, 80) });
    $("#custom-input").value = ""; commit();
  });
  // Another tab changed this user's data → reload it
  window.addEventListener("storage", (e) => {
    if (state.user && e.key === userKey(normalise(state.user.name))) { state.user = loadUser(state.user.name); render(); }
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });

  drawStars();
  const last = store.get(PREFIX + "last");
  if (last) enter(last); else showGate();
  tick(); setInterval(tick, 1000);

  // exposed for tests
  window.__pp = { dayKey, nextReset };
})();
