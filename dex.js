// Omnidex screenshot reading: text recognition runs in the browser (Tesseract.js), then the
// text is matched against the creature list. Screenshots never leave the device.
//
// Matching is deliberately cautious:
//  - "sure": the full creature name appears on one line of the screenshot text → ticked automatically.
//  - "maybe": a long name read with a 1–2 letter mistake and no other close name → suggested, not ticked.
//  - anything else (including "???" undiscovered entries) is ignored and stays unticked.
(function (root) {
  "use strict";

  const norm = (s) => s.toLowerCase().replace(/[’'`´]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

  /** Levenshtein distance, giving up (returns max + 1) once it exceeds max. */
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let rowMin = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < rowMin) rowMin = cur[j];
      }
      if (rowMin > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  /**
   * Match recognised text against creature names.
   * @param {string} text  OCR output (newline-separated lines)
   * @param {string[]} names  every creature name
   * @returns {{ sure: string[], maybe: {name: string, read: string}[] }}
   */
  function matchNames(text, names) {
    const entries = names
      .map((name) => ({ name, key: norm(name) }))
      .filter((e) => e.key)
      .sort((a, b) => b.key.length - a.key.length); // longest first, so "Striped Hermit Crab" beats "Hermit Crab"
    const byKey = new Map(entries.map((e) => [e.key, e]));

    let lines = text.split(/\r?\n/).map((l) => " " + norm(l) + " ").filter((l) => l.trim());
    const sure = new Set();

    // 1) Exact whole-word matches within a single line. Matched text is consumed ("#").
    for (const e of entries) {
      const needle = " " + e.key + " ";
      lines = lines.map((l) => {
        let i;
        while ((i = l.indexOf(needle)) !== -1) {
          sure.add(e.name);
          l = l.slice(0, i) + " # " + l.slice(i + needle.length);
        }
        return l;
      });
    }

    // Leftover text of each line, split into runs of words (broken by consumed text and by
    // number/noise tokens such as "???" read as "22").
    const segmentsOf = (l) => {
      const runs = [];
      let cur = [];
      for (const t of l.trim().split(" ")) {
        if (t === "#" || !/[a-z]/.test(t)) { if (cur.length) runs.push(cur.join(" ")); cur = []; }
        else cur.push(t);
      }
      if (cur.length) runs.push(cur.join(" "));
      return runs;
    };
    let segs = lines.map(segmentsOf).filter((x) => x.length);

    // 2) Names wrapped onto two lines: a whole leftover run on one line + a whole run on the next.
    const pairs = [];
    for (let i = 0; i + 1 < segs.length; i++) {
      for (const a of segs[i]) for (const b of segs[i + 1]) pairs.push(a + " " + b);
    }
    for (const joined of pairs) {
      const e = byKey.get(joined);
      if (e) sure.add(e.name);
    }

    const maybe = new Map();

    // 2b) Part of a run on one line + part of a run on the next (two wrapped names side by side).
    // The halves could belong to different cards, so these are only suggestions.
    const spans = (run) => {
      const t = run.split(" "), out = [];
      for (let i = 0; i < t.length; i++) for (let j = i + 1; j <= t.length; j++) out.push(t.slice(i, j).join(" "));
      return out;
    };
    for (let i = 0; i + 1 < segs.length; i++) {
      const heads = segs[i].flatMap(spans), tails = segs[i + 1].flatMap(spans);
      for (const h of heads) for (const t of tails) {
        const e = byKey.get(h + " " + t);
        if (e && !sure.has(e.name) && !maybe.has(e.name)) maybe.set(e.name, h + " / " + t);
      }
    }

    // 3) Near matches on what's left: only long names, small errors, and no rival name nearly as close.
    const pool = [...segs.flat(), ...pairs];
    for (const run of pool) {
      const toks = run.split(" ");
      for (let start = 0; start < toks.length; start++) {
        for (let w = 1; w <= 6 && start + w <= toks.length; w++) {
          const read = toks.slice(start, start + w).join(" ");
          let best = null, bestD = 99, secondD = 99;
          for (const e of entries) {
            const d = lev(read, e.key, 4);
            if (d < bestD) { secondD = bestD; bestD = d; best = e; }
            else if (d < secondD) secondD = d;
          }
          if (!best || bestD === 0 || best.key.length < 7 || sure.has(best.name)) continue;
          const max = best.key.length >= 14 ? 2 : 1;
          if (bestD <= max && secondD >= bestD + 2 && !maybe.has(best.name)) maybe.set(best.name, read);
        }
      }
    }
    return { sure: [...sure], maybe: [...maybe].map(([name, read]) => ({ name, read })) };
  }

  // ---------- Browser-only: text recognition ----------
  const TESSERACT_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
  let loading = null;
  function loadTesseract() {
    if (root.Tesseract) return Promise.resolve();
    return (loading ||= new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = TESSERACT_URL; s.async = true;
      s.onload = resolve;
      s.onerror = () => { loading = null; reject(new Error("Couldn't load the text reader. Check your connection and try again.")); };
      document.head.append(s);
    }));
  }

  /** Upscale small screenshots and convert to greyscale (optionally inverted) to help recognition. */
  async function prepare(file, invert) {
    const img = await createImageBitmap(file);
    const scale = Math.min(3, Math.max(1, 1800 / img.width));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, c.width, c.height);
    img.close?.();
    const data = ctx.getImageData(0, 0, c.width, c.height), p = data.data;
    for (let i = 0; i < p.length; i += 4) {
      let g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
      if (invert) g = 255 - g;
      p[i] = p[i + 1] = p[i + 2] = g;
    }
    ctx.putImageData(data, 0, 0);
    return c;
  }

  /**
   * Read every screenshot and match names.
   * @param {File[]} files
   * @param {string[]} names
   * @param {(msg: string) => void} onStatus
   */
  async function scanImages(files, names, onStatus) {
    onStatus("Loading the text reader (first time takes a moment)…");
    await loadTesseract();
    const worker = await root.Tesseract.createWorker("eng");
    const sure = new Set(), maybe = new Map();
    let failed = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        onStatus(`Reading screenshot ${i + 1} of ${files.length}…`);
        try {
          // Two passes: normal (auto layout) and inverted (sparse text), to catch light-on-dark labels and grids.
          const passes = [[false, "3"], [true, "11"]];
          for (const [invert, psm] of passes) {
            await worker.setParameters({ tessedit_pageseg_mode: psm });
            const { data } = await worker.recognize(await prepare(files[i], invert));
            const r = matchNames(data.text || "", names);
            r.sure.forEach((n) => sure.add(n));
            r.maybe.forEach((m) => maybe.set(m.name, m.read));
          }
        } catch (err) {
          console.warn("Omnidex scan failed for", files[i].name, err);
          failed++;
        }
      }
    } finally {
      await worker.terminate();
    }
    for (const n of sure) maybe.delete(n);
    return { sure: [...sure], maybe: [...maybe].map(([name, read]) => ({ name, read })), failed };
  }

  const api = { norm, lev, matchNames, scanImages };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PPDex = api;
})(typeof window !== "undefined" ? window : globalThis);
