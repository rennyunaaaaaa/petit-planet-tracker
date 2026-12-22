(() => {
  "use strict";

  // ---------- Daily reset: 06:00 server time ----------
  // Each server keeps a fixed UTC offset all year (no daylight saving).
  const HOUR = 3600e3, DAY = 24 * HOUR;
  const RESET_HOUR = 6;
  const SERVERS = {
    america: { label: "America", utc: -5 },
    europe: { label: "Europe", utc: 1 },
    asia: { label: "Asia", utc: 8 },
    tw: { label: "TW, HK, MO", utc: 8 },
  };
  /** Best guess at the player's server from their device's time zone. */
  function guessServer() {
    const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } })();
    if (/^Asia\/(Taipei|Hong_Kong|Macau)$/.test(tz)) return "tw";
    const off = -new Date().getTimezoneOffset() / 60;
    return off <= -2 ? "america" : off <= 4.5 ? "europe" : "asia";
  }
  let activeServer = (() => { try { const s = JSON.parse(localStorage.getItem("pptracker:server")); return SERVERS[s] ? s : guessServer(); } catch { return guessServer(); } })();
  const shiftOf = (server) => (SERVERS[server].utc - RESET_HOUR) * HOUR;

  /** The "game day" a timestamp belongs to on a server, as YYYY-MM-DD (changes at 06:00 server time). */
  const dayKey = (t = Date.now(), server = activeServer) => new Date(t + shiftOf(server)).toISOString().slice(0, 10);
  /** Timestamp of the next 06:00 server time. */
  const nextReset = (t = Date.now(), server = activeServer) => {
    const sh = shiftOf(server);
    return (Math.floor((t + sh) / DAY) + 1) * DAY - sh;
  };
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
    v: 1, name, day: dayKey(), done: {}, nb: {}, customDone: {}, custom: [], hidden: {}, history: {}, dex: {}, omni: {},
  });

  function loadUser(name) {
    const id = normalise(name);
    let u = store.get(userKey(id));
    if (!u || typeof u !== "object") u = blankUser(name.trim());
    u = Object.assign(blankUser(u.name || name.trim()), u);
    ensureServer(u);
    migrateNames(u);
    rollDay(u);
    const users = store.get(PREFIX + "users") || [];
    if (!users.some((x) => normalise(x) === id)) { users.push(u.name); store.set(PREFIX + "users", users); }
    store.set(PREFIX + "last", u.name);
    return u;
  }
  /**
   * Give older saves a server, and make the tracker follow the user's server.
   * Versions before servers existed always used Asia time, so today's ticks are kept.
   */
  function ensureServer(u) {
    if (!SERVERS[u.server]) {
      const pick = activeServer;
      if (u.day === dayKey(Date.now(), "asia")) u.day = dayKey(Date.now(), pick);
      u.server = pick;
    }
    activeServer = u.server;
    store.set(PREFIX + "server", u.server);
  }

  /** Switch server without losing today's ticks. */
  function setServer(server) {
    if (!SERVERS[server]) return;
    activeServer = server;
    store.set(PREFIX + "server", server);
    if (state.user) { state.user.server = server; state.user.day = dayKey(); saveUser(); render(); }
    tick();
  }

  /** Carry ticks and hidden flags over when a neighbour is renamed in tasks.js. */
  function migrateNames(u) {
    for (const [from, to] of Object.entries(window.PP_RENAMED || {})) {
      if (u.nb[from]) { u.nb[to] = true; delete u.nb[from]; }
      if (u.hidden["nb:" + from]) { u.hidden["nb:" + to] = true; delete u.hidden["nb:" + from]; }
    }
    for (const [tab, map] of Object.entries(window.PP_OMNIDEX_RENAMED || {})) {
      const have = haveOf(u, tab);
      for (const [from, to] of Object.entries(map)) if (have[from]) { have[to] = true; delete have[from]; }
    }
  }
  /** The ticked names for one Omnidex tab. Creatures live in u.dex (older saves), the rest in u.omni[tab]. */
  function haveOf(u, tab) {
    if (!u.omni || typeof u.omni !== "object") u.omni = {};
    if (tab === "creatures") return u.dex;
    if (!u.omni[tab] || typeof u.omni[tab] !== "object") u.omni[tab] = {};
    return u.omni[tab];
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
  // ---------- Omnidex data ----------
  const OMNI = window.PP_OMNIDEX;
  const namesOf = (cat) => cat.sections.flatMap((s) => s.groups.flatMap((g) => g.names));
  const OMNI_NAMES = Object.fromEntries(OMNI.map((c) => [c.id, namesOf(c)]));
  const savedTab = store.get(PREFIX + "dexTab");
  state.dexTab = OMNI.some((c) => c.id === savedTab) ? savedTab : OMNI[0].id;
  const currentCat = () => OMNI.find((c) => c.id === state.dexTab);

  // ---------- Motion helpers ----------
  // Follows the Display setting (Auto uses the device's reduce-motion setting).
  const reduceMotion = () => document.documentElement.dataset.motion === "reduce";
  /** Run fn after `ms` (straight away when the player prefers less motion). */
  const later = (ms, fn) => (reduceMotion() ? (fn(), 0) : setTimeout(fn, ms));

  // ---------- Display settings (theme and motion), saved per device ----------
  const PREFS_KEY = "pptracker:prefs";
  const darkMq = matchMedia("(prefers-color-scheme: dark)"), motionMq = matchMedia("(prefers-reduced-motion: reduce)");
  const PREF_VALUES = { theme: ["system", "light", "dark"], motion: ["system", "reduce", "full"] };
  function getPrefs() {
    const p = store.get(PREFS_KEY) || {};
    return {
      theme: PREF_VALUES.theme.includes(p.theme) ? p.theme : "system",
      motion: PREF_VALUES.motion.includes(p.motion) ? p.motion : "system",
    };
  }
  function applyPrefs() {
    const p = getPrefs(), root = document.documentElement;
    const theme = p.theme === "system" ? (darkMq.matches ? "dark" : "light") : p.theme;
    const motion = p.motion === "system" ? (motionMq.matches ? "reduce" : "full") : p.motion;
    const motionChanged = root.dataset.motion !== motion;
    root.dataset.theme = theme; root.dataset.motion = motion;
    $('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0b1638" : "#1f3f8f");
    markPrefs(p);
    if (motionChanged) window.__skyMotion?.();
  }
  function markPrefs(p = getPrefs()) {
    for (const g of document.querySelectorAll("[data-pref]")) {
      for (const b of g.querySelectorAll("[data-val]")) b.setAttribute("aria-pressed", b.dataset.val === p[g.dataset.pref]);
    }
  }
  let prefTimer = 0;
  function setPref(key, val) {
    store.set(PREFS_KEY, { ...getPrefs(), [key]: val });
    clearTimeout(prefTimer);
    // Turning motion off: let the switch finish sliding first, then go still.
    const goingStill = key === "motion" && document.documentElement.dataset.motion === "full"
      && (val === "reduce" || (val === "system" && motionMq.matches));
    if (goingStill) { markPrefs(); prefTimer = setTimeout(applyPrefs, 420); } else applyPrefs();
  }
  function wirePrefs() {
    darkMq.addEventListener?.("change", applyPrefs);
    motionMq.addEventListener?.("change", applyPrefs);
    for (const g of document.querySelectorAll("[data-pref]")) {
      for (const b of g.querySelectorAll("[data-val]")) b.addEventListener("click", () => setPref(g.dataset.pref, b.dataset.val));
    }
    const btn = $("#settings-btn"), dlg = $("#display-dlg");
    btn.addEventListener("click", openDisplay);
    dlg.addEventListener("close", () => btn.setAttribute("aria-expanded", "false"));
    applyPrefs();
  }
  function openDisplay() {
    closeProfileMenu(false); closeMenu(false);
    applyPrefs(); $("#settings-btn").setAttribute("aria-expanded", "true");
    openDialog($("#display-dlg"));
  }

  // ---------- Sliding switches ----------
  // Every segmented switch (Daily / Omnidex, the Omnidex filter, theme and motion) gets one thumb that slides to
  // whichever option is chosen. It follows aria-pressed / aria-selected, so no other code has to know about it.
  function wireThumbs() {
    for (const g of document.querySelectorAll(".tabs, .segmented")) {
      const thumb = el("span", { class: "seg-thumb", "aria-hidden": "true" });
      g.prepend(thumb); g.classList.add("has-thumb");
      let last = "";
      const place = (animate) => {
        const on = g.querySelector('[aria-pressed="true"], [aria-selected="true"]');
        if (!on || !g.offsetWidth) return;
        if (!g.classList.contains("seg-ready")) animate = false; // the first placement never slides
        const next = `${on.offsetLeft},${on.offsetTop},${on.offsetWidth},${on.offsetHeight}`;
        if (next === last) return;
        last = next;
        if (!animate) g.classList.remove("seg-ready");
        thumb.style.width = on.offsetWidth + "px"; thumb.style.height = on.offsetHeight + "px";
        thumb.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
        if (!animate) { void thumb.offsetWidth; g.classList.add("seg-ready"); }
      };
      new MutationObserver(() => place(true)).observe(g, { subtree: true, attributes: true, attributeFilter: ["aria-pressed", "aria-selected"] });
      new ResizeObserver(() => place(false)).observe(g);
      place(false);
    }
  }
  const DIALOG_OUT = 180, MENU_OUT = 150, VIEW_OUT = 200;

  function openDialog(d) {
    clearTimeout(d._closing); d.classList.remove("closing");
    if (typeof d.showModal === "function") { if (!d.open) d.showModal(); } else d.setAttribute("open", "");
  }
  /** Fade the dialog out, then really close it. */
  function closeDialog(d) {
    if (!d.open || d.classList.contains("closing")) return;
    d.classList.add("closing");
    d._closing = later(DIALOG_OUT, () => {
      d.classList.remove("closing");
      if (typeof d.close === "function") d.close(); else d.removeAttribute("open");
    });
  }
  function wireDialogs() {
    for (const d of document.querySelectorAll("dialog")) {
      d.addEventListener("cancel", (e) => { e.preventDefault(); closeDialog(d); }); // Esc
      d.querySelector('form[method="dialog"]')?.addEventListener("submit", (e) => { e.preventDefault(); closeDialog(d); });
    }
  }

  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2200);
  }

  const countEl = (done, total) => el("span", {
    class: "count" + (total && done >= total ? " complete" : ""), title: `${done} of ${total} done`,
  }, `${done}/${total}`);
  function setCount(node, done, total) {
    node.textContent = `${done}/${total}`;
    node.classList.toggle("complete", total > 0 && done >= total);
    node.title = `${done} of ${total} done`;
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
    syncServerUI();

    $("#who").textContent = u.name;
    $("#profile-btn").setAttribute("aria-label", `${u.name}: profile menu`);
    paintAvatar($("#avatar"), u);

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
        el("div", { class: "card-head" }, el("h3", {}, g.group), countEl(doneN, shownN)),
        list));
    }

    // Neighbours
    const nbGrid = $("#nb-grid"); nbGrid.replaceChildren();
    const nbs = window.PP_NEIGHBOURS.filter((n) => state.edit || !u.hidden["nb:" + n]);
    for (const n of nbs) {
      const hidden = !!u.hidden["nb:" + n];
      const done = !hidden && !!u.nb[n];
      nbGrid.append(el("button", {
        class: "nb" + (done ? " done" : "") + (hidden ? " is-hidden" : ""), type: "button", "aria-pressed": done,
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
    setCount($("#nb-count"), shownNb.filter((n) => u.nb[n]).length, shownNb.length);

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
    $("#ring-pct").textContent = Math.round(frac * 100) + "%";
    const left = t.total - t.done;
    $("#progress-sub").textContent = !t.total ? "Nothing on your list today"
      : left <= 0 ? `All ${t.total} done today`
      : `${t.done} of ${t.total} done, ${left} to go`;
    $(".progress-card").classList.toggle("complete", t.total > 0 && left <= 0);
    const s = streak(u);
    const streakText = s > 0 ? `${s}-day streak` : "Finish today's list to start a streak";
    $("#streak-line").textContent = streakText;
    $("#menu-streak").textContent = streakText;
    $("#all-done").hidden = !(t.total > 0 && t.done >= t.total);
  }

  // ---------- Omnidex ----------
  const plural = (n, cat) => `${n} ${cat.noun[n === 1 ? 0 : 1]}`;
  const countIn = (names, have) => names.reduce((a, n) => a + (have[n] ? 1 : 0), 0);
  function setDex(name, on) {
    const have = haveOf(state.user, state.dexTab);
    if (on) have[name] = true; else delete have[name];
  }
  function switchDexTab(id) {
    if (id === state.dexTab) return;
    state.dexTab = id; state.dexScan = null; $("#dex-status").hidden = true;
    store.set(PREFIX + "dexTab", id);
    renderDex();
  }

  function dexItem(n, have, tag) {
    const on = !!have[n];
    return el("button", {
      class: "dex-item" + (on ? " done" : ""), type: "button", "aria-pressed": on,
      onclick: () => { setDex(n, !on); saveUser(); render(); },
    }, el("span", { class: "check", "aria-hidden": "true" }, CHECK_SVG()),
       el("span", { class: "dex-name" }, n, tag ? el("span", { class: "dex-tag" }, tag) : null));
  }

  function renderDex() {
    const u = state.user, cat = currentCat();

    // Category tabs, each with its own count
    const tabs = $("#dex-tabs");
    tabs.replaceChildren(...OMNI.map((c) => {
      const on = c.id === cat.id, all = OMNI_NAMES[c.id];
      return el("button", {
        class: "subtab", type: "button", role: "tab", id: "dex-tab-" + c.id, "aria-selected": on, tabindex: on ? 0 : -1,
        onclick: () => switchDexTab(c.id),
      }, el("span", { class: "subtab-label" }, c.label),
         el("span", { class: "subtab-count" }, `${countIn(all, haveOf(u, c.id))}/${all.length}`));
    }));

    const have = haveOf(u, cat.id), all = OMNI_NAMES[cat.id];
    $("#dex-title").textContent = cat.label;
    setCount($("#dex-count"), countIn(all, have), all.length);
    $("#dex-hint").textContent = (cat.id === "creatures" ? "Sorted by where they live. " : "")
      + `Tap ${cat.noun[0] === "item" ? "an item" : "a " + cat.noun[0]} to tick it. Saved under your username and never reset.`;
    $("#dex-scan-hint").textContent = `Pick screenshots of your ${cat.label} pages in the Omnidex. Names that can be read clearly are ticked for you, and anything uncertain is left for you to check. Screenshots stay on this device.`;
    $("#dex-search").placeholder = `Search ${cat.noun[1]}`;
    $("#dex-search-label").textContent = `Search ${cat.noun[1]}`;
    for (const b of document.querySelectorAll(".dex-filter .chip")) b.setAttribute("aria-pressed", b.dataset.filter === state.dexFilter);

    const q = window.PPDex.norm(state.dexQuery);
    const keep = (n) => (state.dexFilter === "all" || (state.dexFilter === "have") === !!have[n]) &&
      (!q || window.PPDex.norm(n).includes(q));
    const tags = cat.tags || {};
    const wrap = $("#dex-groups"); wrap.replaceChildren();
    let shownAny = false;
    const fold = COLLAPSIBLE.has(cat.id);
    $("#dex-bulk").hidden = !fold;
    for (const s of cat.sections) {
      const groups = [];
      for (const g of s.groups) {
        const names = g.names.filter(keep);
        if (!names.length) continue;
        groups.push(dexBlock(cat, {
          key: groupKey(s, g), main: !s.title, title: g.group, fold, searching: !!q,
          count: [countIn(g.names, have), g.names.length],
          body: [el("div", { class: "dex-grid" }, names.map((n) => dexItem(n, have, tags[n])))],
        }));
      }
      if (!groups.length) continue;
      shownAny = true;
      if (!s.title) { wrap.append(...groups); continue; }
      const sNames = s.groups.flatMap((g) => g.names);
      groups.forEach((g) => g.classList.add("dex-sub"));
      wrap.append(dexBlock(cat, {
        key: "s:" + s.title, main: true, title: s.title, fold, searching: !!q, area: AREAS[s.title], note: s.note,
        count: [countIn(sNames, have), sNames.length], body: groups, openByDefault: true,
      }));
    }
    if (!shownAny) wrap.append(el("p", { class: "muted small dex-empty" },
      state.dexFilter === "missing" && !q ? `You've found every ${cat.noun[0]}.` : `No ${cat.noun[1]} match.`));

    renderScanResult();
  }

  // Long tabs fold into sections; creature areas get their own colour so it's clear where each spawns.
  const COLLAPSIBLE = new Set(["creatures", "plants", "dishes", "furniture", "clothing"]);
  const AREAS = {
    "Hexia": { cls: "area-hexia", badge: "Hexia only" },
    "Taffeh": { cls: "area-taffeh", badge: "Taffeh only" },
    "Hexia & Taffeh": { cls: "area-both", badge: "Both star systems" },
    "Season of Snowfall islet": { cls: "area-snow", badge: "Islet only" },
  };
  const groupKey = (s, g) => "g:" + (s.title || "") + "/" + g.group;
  const foldState = store.get(PREFIX + "dexOpen") || {};
  const isOpen = (tab, key, dflt) => (foldState[tab] && key in foldState[tab] ? foldState[tab][key] : dflt);
  function setOpen(tab, key, open) {
    (foldState[tab] ||= {})[key] = open;
    store.set(PREFIX + "dexOpen", foldState);
  }
  function setAllOpen(open) {
    const cat = currentCat();
    for (const s of cat.sections) {
      if (s.title) setOpen(cat.id, "s:" + s.title, open);
      for (const g of s.groups) setOpen(cat.id, groupKey(s, g), open);
    }
    renderDex();
  }
  const CHEVRON = () => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("class", "fold-chevron"); s.setAttribute("aria-hidden", "true");
    s.innerHTML = '<path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
    return s;
  };

  /** One heading + its contents: a <details> fold on long tabs, a plain section otherwise. */
  function dexBlock(cat, { key, main, title, count, body, fold, searching, area, note, openByDefault = false }) {
    const cls = (main ? "dex-section" : "dex-group") + (area ? " area " + area.cls : "");
    const head = el("div", { class: "dex-head" },
      el("div", { class: "dex-title-row" },
        el(main ? "h4" : "h5", { class: "dex-title" }, title),
        area ? el("span", { class: "area-badge" }, area.badge) : null),
      note ? el("p", { class: "dex-note" }, note) : null);
    if (!fold) {
      return el("section", { class: cls }, el("div", { class: "dex-head-row" }, head, countEl(...count)), ...body);
    }
    const d = el("details", { class: cls + " fold", open: searching || isOpen(cat.id, key, openByDefault) });
    d.append(el("summary", { class: "dex-head-row" }, head, countEl(...count), CHEVRON()), el("div", { class: "fold-body" }, ...body));
    d.addEventListener("toggle", () => { if (!state.dexQuery.trim()) setOpen(cat.id, key, d.open); });
    return d;
  }

  function renderScanResult() {
    const box = $("#dex-result"), r = state.dexScan;
    box.hidden = !r;
    if (!r) return;
    const cat = currentCat(), have = haveOf(state.user, cat.id);
    const pending = r.maybe.filter((m) => !have[m.name]);
    const parts = [];
    if (r.ticked.length) {
      parts.push(el("p", { class: "small" }, el("strong", {}, `Ticked ${r.ticked.length} new ${cat.noun[r.ticked.length === 1 ? 0 : 1]}: `),
        r.ticked.join(", ")));
    }
    if (r.already) parts.push(el("p", { class: "small muted" }, `${plural(r.already, cat)} ${r.already === 1 ? "was" : "were"} already ticked.`));
    if (pending.length) {
      parts.push(el("p", { class: "small" }, el("strong", {}, "Not sure about these. "), "Tap any you really have:"),
        el("div", { class: "maybe-list" }, pending.map((m) => el("button", {
          class: "chip", type: "button", title: `Read as "${m.read}"`,
          onclick: () => { setDex(m.name, true); saveUser(); render(); },
        }, "＋ " + m.name))));
    }
    if (!r.ticked.length && !r.already && !pending.length) {
      parts.push(el("p", { class: "small" }, `No ${cat.noun[0]} names could be read. Try full-size screenshots of the ${cat.label} pages where the names are visible — undiscovered "???" entries can't be identified.`));
    }
    if (r.failed) parts.push(el("p", { class: "small error" }, `${r.failed} image${r.failed === 1 ? "" : "s"} couldn't be read.`));
    parts.push(el("p", { class: "tiny muted" }, "Anything not listed here was left as it was. Tick the rest yourself below."));
    box.replaceChildren(...parts);
  }

  async function scanFiles(files) {
    if (!files.length || state.scanning) return;
    const status = $("#dex-status"), btn = $(".file-btn");
    const cat = currentCat();
    state.scanning = true; btn.classList.add("busy"); status.hidden = false; status.classList.remove("error");
    try {
      const r = await window.PPDex.scanImages(files, OMNI_NAMES[cat.id], (m) => { status.textContent = m; });
      const have = haveOf(state.user, cat.id);
      const ticked = r.sure.filter((n) => !have[n]);
      const already = r.sure.length - ticked.length;
      ticked.forEach((n) => { have[n] = true; });
      saveUser();
      if (state.dexTab === cat.id) state.dexScan = { ticked, already, maybe: r.maybe, failed: r.failed };
      render();
      status.textContent = `Done — read ${files.length} screenshot${files.length === 1 ? "" : "s"} for ${cat.label}.`;
      if (ticked.length) toast(`Ticked ${plural(ticked.length, cat)}`);
    } catch (err) {
      status.textContent = err.message || "Something went wrong while reading the screenshots.";
      status.classList.add("error");
    } finally {
      state.scanning = false; btn.classList.remove("busy");
    }
  }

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
    if (after.total && after.done === after.total && before.done !== after.done) toast("All done for today");
  }

  // ---------- Views ----------
  // Switching between the welcome screen and the tracker fades one out, scrolls up, then fades the other in.
  let viewSwap = 0;
  const waitScrollTop = () => new Promise((done) => {
    if (window.scrollY < 2 || reduceMotion()) { window.scrollTo(0, 0); return done(); }
    const finish = () => { window.removeEventListener("scrollend", finish); clearTimeout(t); done(); };
    const t = setTimeout(finish, 450);
    window.addEventListener("scrollend", finish);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  async function swapView(showEls, hideEls, after) {
    const id = ++viewSwap;
    const leaving = hideEls.filter((n) => !n.hidden);
    for (const n of [...showEls, ...hideEls]) n.classList.remove("view-in", "view-out");
    if (leaving.length && !reduceMotion()) {
      leaving.forEach((n) => n.classList.add("view-out"));
      await Promise.all([new Promise((r) => setTimeout(r, VIEW_OUT)), waitScrollTop()]);
      if (id !== viewSwap) return; // a newer switch took over
    } else window.scrollTo(0, 0);
    hideEls.forEach((n) => { n.hidden = true; n.classList.remove("view-out"); });
    showEls.forEach((n) => { n.hidden = false; if (!reduceMotion()) n.classList.add("view-in"); });
    after?.();
    setTimeout(() => { if (id === viewSwap) showEls.forEach((n) => n.classList.remove("view-in")); }, 400);
  }
  function showGate() {
    state.user = null;
    closeProfileMenu(false);
    const known = $("#known-users"); known.replaceChildren();
    for (const name of store.get(PREFIX + "users") || []) {
      known.append(el("button", { class: "chip", type: "button", onclick: () => enter(name) }, name));
    }
    $("#username").value = "";
    swapView([$("#gate")], [$("#tracker"), $("#profile-btn")], () => $("#username").focus({ preventScroll: true }));
  }
  function enter(name) {
    if (!name || name.trim().length < 2) return;
    state.user = loadUser(name);
    saveUser();
    state.edit = false; state.dexScan = null; $("#dex-status").hidden = true;
    render();
    tick(); // show this user's server and countdown straight away
    swapView([$("#tracker"), $("#profile-btn")], [$("#gate")]);
  }

  // ---------- Profile menu (top right) ----------
  const profileItems = () => [...$("#profile-menu").querySelectorAll(".menu-item")];
  function placeProfileMenu() {
    const r = $("#profile-btn").getBoundingClientRect(), menu = $("#profile-menu");
    const w = Math.min(280, window.innerWidth - 16);
    menu.style.width = w + "px";
    menu.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + "px";
    menu.style.top = r.bottom + 6 + "px";
  }
  function openProfileMenu(focusLast = false) {
    const u = state.user; if (!u) return;
    closeMenu(false);
    $("#menu-name").textContent = u.name;
    paintAvatar($("#menu-avatar"), u);
    const menu = $("#profile-menu"), scrim = $("#profile-scrim");
    clearTimeout(menu._closing); menu.classList.remove("closing"); scrim.classList.remove("closing");
    menu.hidden = false; placeProfileMenu();
    scrim.hidden = false; document.body.classList.add("profile-open");
    $("#profile-btn").setAttribute("aria-expanded", "true");
    const items = profileItems();
    (focusLast ? items[items.length - 1] : items[0]).focus();
  }
  function closeProfileMenu(refocus = true) {
    const menu = $("#profile-menu"), scrim = $("#profile-scrim");
    if (menu.hidden || menu.classList.contains("closing")) return;
    menu.classList.add("closing"); scrim.classList.add("closing");
    $("#profile-btn").setAttribute("aria-expanded", "false");
    if (refocus) $("#profile-btn").focus();
    menu._closing = later(MENU_OUT, () => {
      menu.hidden = true; scrim.hidden = true;
      menu.classList.remove("closing"); scrim.classList.remove("closing");
      document.body.classList.remove("profile-open");
    });
  }
  function profileAction(act) {
    closeProfileMenu(act !== "switch");
    if (act === "picture") openAvatar();
    else if (act === "backup") openBackup();
    else if (act === "switch") { store.set(PREFIX + "last", null); showGate(); }
  }
  function wireProfileMenu() {
    const btn = $("#profile-btn"), menu = $("#profile-menu");
    const shut = () => menu.hidden || menu.classList.contains("closing");
    btn.addEventListener("click", () => (shut() ? openProfileMenu() : closeProfileMenu()));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); openProfileMenu(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); openProfileMenu(true); }
    });
    for (const item of profileItems()) item.addEventListener("click", () => profileAction(item.dataset.act));
    menu.addEventListener("keydown", (e) => {
      const items = profileItems(), i = items.indexOf(document.activeElement), n = items.length;
      let next = null;
      if (e.key === "ArrowDown") next = (i + 1) % n;
      else if (e.key === "ArrowUp") next = (i - 1 + n) % n;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = n - 1;
      else if (e.key === "Escape") { e.preventDefault(); closeProfileMenu(); return; }
      else if (e.key === "Tab") { closeProfileMenu(false); return; }
      if (next != null) { e.preventDefault(); items[next].focus(); }
    });
    menu.addEventListener("pointermove", (e) => {
      const item = e.target.closest(".menu-item");
      if (item && document.activeElement !== item) item.focus({ preventScroll: true });
    });
    document.addEventListener("pointerdown", (e) => {
      if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) closeProfileMenu(false);
    });
    window.addEventListener("resize", () => closeProfileMenu(false));
    window.addEventListener("scroll", () => { if (!menu.hidden) placeProfileMenu(); }, { passive: true });
  }

  // ---------- Server menu (a styled listbox; native <select> menus can't be styled) ----------
  const SERVER_IDS = Object.keys(SERVERS);
  const utcLabel = (s) => `UTC${s.utc < 0 ? "−" : "+"}${Math.abs(s.utc)}`;
  const localReset = (id) => new Date(nextReset(Date.now(), id)).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  let menuActive = 0;

  function syncServerUI() {
    const s = SERVERS[activeServer];
    if ($("#server-name").textContent !== s.label) $("#server-name").textContent = s.label;
    $("#server-btn").setAttribute("aria-label", `Server: ${s.label}, ${utcLabel(s)}. Change server`);
  }
  function renderMenu() {
    const menu = $("#server-list");
    menu.replaceChildren(...SERVER_IDS.map((id, i) => {
      const s = SERVERS[id], on = id === activeServer;
      return el("li", {
        role: "option", id: "server-opt-" + id, "aria-selected": on,
        class: "menu-opt" + (i === menuActive ? " active" : ""),
        onclick: () => chooseServer(id),
        onpointermove: () => { if (menuActive !== i) { menuActive = i; highlightMenu(); } },
      }, el("span", { class: "menu-check", "aria-hidden": "true" }, on ? CHECK_SVG() : null),
         el("span", { class: "menu-text" },
           el("span", { class: "menu-name" }, s.label),
           el("span", { class: "menu-sub" }, `Resets ${localReset(id)} your time`)),
         el("span", { class: "menu-utc" }, utcLabel(s)));
    }));
    highlightMenu();
  }
  function highlightMenu() {
    const menu = $("#server-list");
    [...menu.children].forEach((li, i) => li.classList.toggle("active", i === menuActive));
    menu.setAttribute("aria-activedescendant", "server-opt-" + SERVER_IDS[menuActive]);
  }
  function placeMenu() {
    const r = $("#server-btn").getBoundingClientRect(), menu = $("#server-list");
    const w = Math.min(300, window.innerWidth - 16);
    menu.style.width = w + "px";
    menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + "px";
    menu.style.top = r.bottom + 6 + "px";
  }
  function openMenu() {
    closeProfileMenu(false);
    menuActive = SERVER_IDS.indexOf(activeServer);
    renderMenu();
    clearTimeout($("#server-list")._closing); $("#server-list").classList.remove("closing");
    $("#server-list").hidden = false;
    placeMenu();
    $("#server-btn").setAttribute("aria-expanded", "true");
    $("#server-list").focus();
  }
  function closeMenu(refocus = true) {
    const menu = $("#server-list");
    if (menu.hidden || menu.classList.contains("closing")) return;
    menu.classList.add("closing");
    $("#server-btn").setAttribute("aria-expanded", "false");
    if (refocus) $("#server-btn").focus();
    menu._closing = later(MENU_OUT, () => { menu.hidden = true; menu.classList.remove("closing"); });
  }
  function chooseServer(id) {
    closeMenu();
    if (id === activeServer) return;
    setServer(id);
    toast(`Using ${SERVERS[id].label} server time`);
  }
  function wireServerMenu() {
    const btn = $("#server-btn"), menu = $("#server-list");
    btn.addEventListener("click", () => (menu.hidden || menu.classList.contains("closing") ? openMenu() : closeMenu()));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); openMenu(); }
    });
    menu.addEventListener("keydown", (e) => {
      const n = SERVER_IDS.length;
      if (e.key === "ArrowDown") menuActive = (menuActive + 1) % n;
      else if (e.key === "ArrowUp") menuActive = (menuActive - 1 + n) % n;
      else if (e.key === "Home") menuActive = 0;
      else if (e.key === "End") menuActive = n - 1;
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); chooseServer(SERVER_IDS[menuActive]); return; }
      else if (e.key === "Escape") { e.preventDefault(); closeMenu(); return; }
      else if (e.key === "Tab") { closeMenu(false); return; }
      else return;
      e.preventDefault();
      highlightMenu();
    });
    document.addEventListener("pointerdown", (e) => {
      if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) closeMenu(false);
    });
    window.addEventListener("resize", () => closeMenu(false));
    window.addEventListener("scroll", () => { if (!menu.hidden) placeMenu(); }, { passive: true });
    syncServerUI();
  }

  // ---------- Countdown & day rollover ----------
  const pad = (n) => String(n).padStart(2, "0");
  function tick() {
    const next = nextReset(), ms = Math.max(0, next - Date.now());
    syncServerUI();
    const info = `Resets at 06:00 server time, ${localReset(activeServer)} your time`;
    if ($("#reset-local").textContent !== info) {
      $("#reset-local").textContent = info;
      $("#reset").title = `Daily tasks reset every day at 06:00 ${SERVERS[activeServer].label} server time (${localReset(activeServer)} your time)`;
    }
    const h = Math.floor(ms / HOUR), m = Math.floor((ms % HOUR) / 60e3), sec = Math.floor((ms % 60e3) / 1e3);
    $("#countdown").textContent = `${pad(h)}:${pad(m)}:${pad(sec)}`;
    if (state.user && rollDay(state.user)) { saveUser(); render(); toast("A new day: your list has been reset"); }
  }

  // ---------- Profile picture (stored per username, outside the user object; carried in the transfer code) ----------
  const AVATAR_OUT = 256, AVATAR_BYTES = 25 * 1024 * 1024;
  const avatarKey = (name) => PREFIX + "avatar:" + normalise(name);
  const getAvatar = (name) => { try { return localStorage.getItem(avatarKey(name)); } catch { return mem[avatarKey(name)] ?? null; } };
  /** Only small image data URLs that this page made are accepted from a transfer code. */
  const isAvatarData = (v) => typeof v === "string" && v.length < 600 * 1024 && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v);
  function paintAvatar(node, u) {
    const pic = getAvatar(u.name);
    node.replaceChildren();
    node.classList.toggle("has-pic", !!pic);
    if (pic) { node.style.background = ""; node.append(el("img", { src: pic, alt: "" })); }
    else {
      node.textContent = u.name.charAt(0).toUpperCase();
      node.style.background = `linear-gradient(145deg, ${colourFor(u.name)}, #3f8f86)`;
    }
  }
  function syncAvatarDialog() {
    paintAvatar($("#avatar-preview"), state.user);
    $("#avatar-remove").hidden = !getAvatar(state.user.name);
  }
  function avatarError(msg) { const e = $("#avatar-error"); e.textContent = msg || ""; e.hidden = !msg; }
  function openAvatar() {
    avatarError(""); endCrop(); syncAvatarDialog();
    openDialog($("#avatar-dlg"));
  }
  const loadImage = (file) => new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("decode")); };
    img.src = url;
  });
  async function setAvatarFromFile(file) {
    avatarError("");
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return avatarError("Please choose a PNG, JPG, WebP or GIF picture.");
    if (file.size > AVATAR_BYTES) return avatarError("That file is too large. Please choose one under 25 MB.");
    let img;
    try { img = await loadImage(file); } catch { return avatarError("That picture couldn't be opened. Try saving it as a PNG or JPG."); }
    if (!img.naturalWidth || !img.naturalHeight) return avatarError("That picture couldn't be opened. Try saving it as a PNG or JPG.");
    startCrop(img);
  }

  // ----- Crop step: the square view is exactly what gets saved -----
  // crop.scale = screen px per image px; crop.x / crop.y = image's top-left corner inside the view.
  let crop = null;
  const cropSize = () => $("#crop-view").clientWidth;
  function clampCrop() {
    const v = cropSize(), w = crop.img.naturalWidth * crop.scale, h = crop.img.naturalHeight * crop.scale;
    crop.x = Math.min(0, Math.max(v - w, crop.x));
    crop.y = Math.min(0, Math.max(v - h, crop.y));
  }
  function drawCrop() {
    const cv = $("#crop-canvas"), v = cropSize(), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(v * dpr)) { cv.width = cv.height = Math.round(v * dpr); }
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, v, v);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(crop.img, crop.x, crop.y, crop.img.naturalWidth * crop.scale, crop.img.naturalHeight * crop.scale);
  }
  /** Zoom to `zoom` (1 = picture just fills the square), keeping the view point (px, py) still. */
  function zoomCrop(zoom, px = cropSize() / 2, py = cropSize() / 2) {
    zoom = Math.min(4, Math.max(1, zoom));
    const next = crop.base * zoom, k = next / crop.scale;
    crop.x = px - (px - crop.x) * k; crop.y = py - (py - crop.y) * k;
    crop.scale = next; crop.zoom = zoom;
    $("#crop-zoom").value = zoom;
    clampCrop(); drawCrop();
  }
  function startCrop(img) {
    $("#avatar-crop").hidden = false;
    $("#avatar-dlg").querySelector(".avatar-pick").hidden = true;
    const v = cropSize(), w = img.naturalWidth, h = img.naturalHeight;
    const base = v / Math.min(w, h);
    // Start centred for wide pictures and from the top for tall ones (keeps the face in a full-body shot).
    crop = { img, base, scale: base, zoom: 1, x: (v - w * base) / 2, y: h > w ? 0 : (v - h * base) / 2 };
    $("#crop-zoom").value = 1;
    clampCrop(); drawCrop();
    $("#crop-view").focus();
  }
  function endCrop() {
    crop = null;
    $("#avatar-crop").hidden = true;
    $("#avatar-dlg").querySelector(".avatar-pick").hidden = false;
  }
  function saveCrop() {
    if (!crop) return;
    const v = cropSize();
    const sx = -crop.x / crop.scale, sy = -crop.y / crop.scale, side = v / crop.scale;
    const out = Math.max(1, Math.min(AVATAR_OUT, Math.round(side)));
    const c = document.createElement("canvas"); c.width = c.height = out;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(crop.img, sx, sy, side, side, 0, 0, out, out);
    let data = c.toDataURL("image/webp", 0.9);
    if (!data.startsWith("data:image/webp")) data = c.toDataURL("image/png");
    try { localStorage.setItem(avatarKey(state.user.name), data); }
    catch { return avatarError("This browser has no room left to save the picture. Try a simpler image."); }
    endCrop(); syncAvatarDialog(); paintAvatar($("#avatar"), state.user);
    toast("Profile picture updated");
  }
  function wireCrop() {
    const view = $("#crop-view");
    let drag = null;
    view.addEventListener("pointerdown", (e) => {
      if (!crop) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      view.setPointerCapture(e.pointerId); view.classList.add("dragging");
    });
    view.addEventListener("pointermove", (e) => {
      if (!crop || !drag || e.pointerId !== drag.id) return;
      crop.x += e.clientX - drag.x; crop.y += e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      clampCrop(); drawCrop();
    });
    const stop = () => { drag = null; view.classList.remove("dragging"); };
    view.addEventListener("pointerup", stop); view.addEventListener("pointercancel", stop);
    view.addEventListener("wheel", (e) => {
      if (!crop) return;
      e.preventDefault();
      const r = view.getBoundingClientRect();
      zoomCrop(crop.zoom * Math.exp(-e.deltaY / 400), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    view.addEventListener("keydown", (e) => {
      if (!crop) return;
      const step = e.shiftKey ? 40 : 10;
      const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
      if (moves[e.key]) { e.preventDefault(); crop.x += moves[e.key][0]; crop.y += moves[e.key][1]; clampCrop(); drawCrop(); }
      else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomCrop(crop.zoom * 1.15); }
      else if (e.key === "-") { e.preventDefault(); zoomCrop(crop.zoom / 1.15); }
      else if (e.key === "Enter") { e.preventDefault(); saveCrop(); }
    });
    $("#crop-zoom").addEventListener("input", (e) => crop && zoomCrop(+e.target.value));
    $("#crop-cancel").addEventListener("click", () => { endCrop(); avatarError(""); });
    $("#crop-save").addEventListener("click", saveCrop);
    $("#avatar-dlg").addEventListener("close", endCrop);
  }
  function removeAvatar() {
    try { localStorage.removeItem(avatarKey(state.user.name)); } catch { delete mem[avatarKey(state.user.name)]; }
    avatarError(""); syncAvatarDialog(); paintAvatar($("#avatar"), state.user);
    toast("Profile picture removed");
  }

  // ---------- Backup / move device ----------
  const encode = (obj) => btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
  const decode = (str) => JSON.parse(decodeURIComponent(escape(atob(str.trim()))));
  function openBackup() {
    const avatar = getAvatar(state.user.name);
    $("#backup-code").value = encode({ app: "pptracker", user: state.user, ...(avatar ? { avatar } : {}) });
    $("#import-code").value = ""; $("#import-error").hidden = true;
    openDialog($("#backup"));
  }
  function doImport() {
    const err = $("#import-error"); err.hidden = true;
    try {
      const data = decode($("#import-code").value);
      if (data.app !== "pptracker" || !data.user) throw new Error();
      const name = state.user.name;
      if (data.avatar != null && !isAvatarData(data.avatar)) throw new Error();
      state.user = Object.assign(blankUser(name), data.user, { name });
      // A code without a picture leaves the current one alone.
      if (data.avatar) {
        try { localStorage.setItem(avatarKey(name), data.avatar); }
        catch { err.textContent = "Progress imported, but this browser had no room left for the profile picture."; err.hidden = false; }
      }
      ensureServer(state.user); migrateNames(state.user); rollDay(state.user); saveUser(); render(); tick();
      if (err.hidden) { closeDialog($("#backup")); toast("Progress imported"); }
    } catch { err.textContent = "That code doesn't look right — copy the whole thing and try again."; err.hidden = false; }
  }

  // ---------- Sky: blinking stars, the odd shooting star, and planets that drift around ----------
  function startSky() {
    const sky = $(".sky"), c = $("#stars"), ctx = c.getContext("2d");
    let reduce = reduceMotion(), visible = true;
    let w = 0, h = 0, stars = [], blinks = [], shooting = null, nextShoot = 0;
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
    function drawShooting(now) {
      if (!shooting) {
        if (now < nextShoot) return;
        const dir = Math.random() < .5 ? -1 : 1;
        shooting = { x: w * (.15 + Math.random() * .7), y: h * (.05 + Math.random() * .3), dx: dir * (220 + Math.random() * 160), dy: 90 + Math.random() * 70, start: now, dur: 900 + Math.random() * 400 };
      }
      const p = (now - shooting.start) / shooting.dur;
      if (p >= 1) { shooting = null; nextShoot = now + 9000 + Math.random() * 14000; return; }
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
    // Re-measure when the sky resizes, the title or clock moves, or the profile button appears.
    const ro = new ResizeObserver(() => { layout(); if (reduce) drawStill(); });
    for (const n of [sky, $(".sky-inner"), $(".topbar")]) ro.observe(n);
    // Rest when the sky is scrolled out of view.
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(sky);
    // The Display setting can switch motion on or off at any time.
    function setMotion() { reduce = reduceMotion(); if (reduce) { stop(); drawStill(); } else start(); }
    return { layout, setMotion };
  }

  // ---------- Wire up ----------
  $("#gate-form").addEventListener("submit", (e) => { e.preventDefault(); enter($("#username").value); });
  $("#toggle-done").addEventListener("click", () => { state.hideDone = !state.hideDone; store.set(PREFIX + "hideDone", state.hideDone); render(); });
  $("#toggle-edit").addEventListener("click", () => { state.edit = !state.edit; render(); });
  wireProfileMenu();
  wireDialogs();
  wirePrefs();
  wireThumbs();
  $("#avatar-remove").addEventListener("click", removeAvatar);
  wireCrop();
  $("#avatar-file").addEventListener("change", async (e) => {
    const input = e.target, btn = input.closest(".file-btn");
    btn.classList.add("busy");
    try { await setAvatarFromFile(input.files[0]); } finally { btn.classList.remove("busy"); input.value = ""; }
  });
  $("#copy-code").addEventListener("click", async () => {
    const ta = $("#backup-code");
    try { await navigator.clipboard.writeText(ta.value); } catch { ta.select(); document.execCommand?.("copy"); }
    toast("Code copied");
  });
  $("#do-import").addEventListener("click", doImport);
  wireServerMenu();
  // Switching Daily / Omnidex fades the content out, glides back to the top, then fades the new view in.
  let tabSwap = 0;
  async function switchView(view) {
    if (view === state.view) return;
    const id = ++tabSwap, content = $(".content");
    state.view = view; store.set(PREFIX + "view", view);
    for (const b of document.querySelectorAll(".tab")) b.setAttribute("aria-selected", b.dataset.view === view);
    content.classList.remove("view-in");
    if (!reduceMotion()) {
      content.classList.add("view-out");
      await Promise.all([new Promise((r) => setTimeout(r, 160)), waitScrollTop()]);
      if (id !== tabSwap) return;
    } else window.scrollTo(0, 0);
    content.classList.remove("view-out");
    render();
    if (!reduceMotion()) {
      content.classList.add("view-in");
      setTimeout(() => { if (id === tabSwap) content.classList.remove("view-in"); }, 400);
    }
  }
  for (const b of document.querySelectorAll(".tab")) b.addEventListener("click", () => switchView(b.dataset.view));
  $(".tabs").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const view = state.view === "daily" ? "dex" : "daily";
    $(`.tab[data-view="${view}"]`).focus();
    switchView(view);
  });
  $("#dex-tabs").addEventListener("keydown", (e) => {
    const i = OMNI.findIndex((c) => c.id === state.dexTab);
    let j = null;
    if (e.key === "ArrowRight") j = (i + 1) % OMNI.length;
    else if (e.key === "ArrowLeft") j = (i - 1 + OMNI.length) % OMNI.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = OMNI.length - 1;
    if (j == null) return;
    e.preventDefault(); switchDexTab(OMNI[j].id); $("#dex-tab-" + OMNI[j].id).focus();
  });
  $("#dex-files").addEventListener("change", (e) => { const f = [...e.target.files]; e.target.value = ""; scanFiles(f); });
  $("#dex-search").addEventListener("input", (e) => { state.dexQuery = e.target.value; renderDex(); });
  $("#dex-expand").addEventListener("click", () => setAllOpen(true));
  $("#dex-collapse").addEventListener("click", () => setAllOpen(false));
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

  // ---------- Page width: fill a 16:9 screen, no wider ----------
  // On screens wider than 16:9 (e.g. 21:9) the content stops at the width a 16:9 screen of the same
  // height would have, and only the background stretches.
  function sizePage() {
    const w = Math.max(1280, Math.round((screen.height || 1080) * 16 / 9));
    document.documentElement.style.setProperty("--page-max", w + "px");
  }
  // On wide screens the reset countdown and server picker live in the sidebar; elsewhere in the header.
  const wideMq = matchMedia("(min-width: 1000px)");
  function placeClock() {
    const slot = $("#side-clock"), wide = wideMq.matches;
    const target = wide ? slot : $(".sky-inner");
    if ($("#reset").parentElement !== target) { closeMenu(false); target.append($("#reset"), $("#reset-local")); }
    slot.hidden = !wide;
    window.__skyLayout?.();
  }
  sizePage(); placeClock();
  window.addEventListener("resize", sizePage);
  wideMq.addEventListener("change", placeClock);

  const skyCtl = startSky();
  window.__skyLayout = skyCtl.layout;
  window.__skyMotion = skyCtl.setMotion;
  // On phones and tablets the Daily / Omnidex switch floats at the top while you scroll; give it a shadow once it's floating.
  const viewTabs = $(".tabs");
  const markStuck = () => viewTabs.classList.toggle("stuck", !wideMq.matches && viewTabs.offsetParent !== null
    && viewTabs.getBoundingClientRect().top <= parseFloat(getComputedStyle(viewTabs).top) + 0.5 && window.scrollY > 0);
  // The settings button turns solid once it floats over the page instead of the sky.
  const settingsBtn = $("#settings-btn"), profileBtn = $("#profile-btn"), skyEl = $(".sky");
  const markOver = () => {
    const over = window.scrollY > skyEl.offsetHeight - 110;
    settingsBtn.classList.toggle("over-page", over); profileBtn.classList.toggle("over-page", over);
  };
  const onScroll = () => { markStuck(); markOver(); };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  onScroll();
  const last = store.get(PREFIX + "last");
  if (last) enter(last); else showGate();
  tick(); setInterval(tick, 1000);

  // exposed for tests
  window.__pp = { dayKey, nextReset, SERVERS };
})();
