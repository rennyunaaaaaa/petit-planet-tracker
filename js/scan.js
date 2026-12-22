// Ticking the Omnidex from screenshots. A quiet tip above the checklist opens the scan dialog; once
// the tip is closed, the Scan button by the search box opens it instead. Choosing or dropping
// screenshots, the progress and the results all happen in the dialog.
import { $, el, later } from "./dom.js";
import { state, render, addRenderer } from "./state.js";
import { haveOf, setHave, saveUser, markSeen } from "./user.js";
import { toast, undoToast, openDialog, isShowing } from "./ui.js";
import { NAMES, currentCat } from "./dex.js";
import { scanImages } from "./scanner.js";

const TIP_OUT = 260; // the tip folds away (matches the CSS)
const plural = (n, cat) => `${n} ${cat.noun[n === 1 ? 0 : 1]}`;
const dialog = () => $("#scan-dlg");

function openScan() {
  if (!isShowing(dialog())) openDialog(dialog());
}

function showProblem(msg) {
  openScan();
  state.scan = { tab: state.dexTab, status: msg, error: true };
  drawScan();
}

/** Read screenshots for the current category, tick the names that are certain, and show what was found. */
async function scanFiles(files) {
  if (state.scanning) return;
  const u = state.user, cat = currentCat();
  const scan = { tab: cat.id, status: "Getting ready…" }; // a category switch or a new scan replaces it
  openScan();
  state.scan = scan;
  state.scanning = true;
  drawScan();
  try {
    const found = await scanImages(files, NAMES[cat.id], (msg) => { scan.status = msg; drawStatus(); });
    if (state.user !== u) return; // they switched user meanwhile: this scan isn't theirs
    const have = haveOf(u, cat.id);
    const ticked = found.sure.filter((name) => !have[name]);
    ticked.forEach((name) => { have[name] = true; });
    saveUser();
    scan.status = `Done — read ${files.length} screenshot${files.length === 1 ? "" : "s"} for ${cat.label}.`;
    scan.result = { ticked, already: found.sure.length - ticked.length, maybe: found.maybe, failed: found.failed };
    // The results have their own Undo; if the dialog was closed meanwhile, a toast offers it instead.
    if (ticked.length && !(isShowing(dialog()) && state.scan === scan)) {
      undoToast(`Ticked ${plural(ticked.length, cat)}`, () => undoScan(scan, cat));
    }
  } catch (err) {
    scan.status = err.message || "Something went wrong while reading the screenshots.";
    scan.error = true;
  } finally {
    state.scanning = false;
    render();
  }
}

function undoScan(scan, cat) {
  const have = haveOf(state.user, cat.id), n = scan.result.ticked.length;
  scan.result.ticked.forEach((name) => { delete have[name]; });
  saveUser();
  if (state.scan === scan) state.scan = { tab: cat.id, status: `Unticked those ${plural(n, cat)} again.` };
  render();
}

// ---------- Drawing ----------
function drawStatus() {
  const box = $("#scan-status"), scan = state.scan;
  box.hidden = !scan?.status;
  box.textContent = scan?.status || "";
  box.classList.toggle("error", !!scan?.error);
}

function drawResult() {
  const box = $("#scan-result"), scan = state.scan, r = scan?.result;
  box.hidden = !r;
  if (!r) return box.replaceChildren();
  const cat = currentCat(), have = haveOf(state.user, cat.id);
  const unsure = r.maybe.filter((m) => !have[m.name]);
  const parts = [];
  const n = r.ticked.length;
  if (n) {
    parts.push(
      el("p", { class: "small scan-ticked" }, el("strong", {}, `Ticked ${n} new ${cat.noun[n === 1 ? 0 : 1]}.`), " ",
        el("button", { class: "link-btn", type: "button", onclick: () => undoScan(scan, cat) }, "Undo")),
      el("p", { class: "small muted" }, r.ticked.join(", ")));
  }
  if (r.already) parts.push(el("p", { class: "small muted" }, `${plural(r.already, cat)} ${r.already === 1 ? "was" : "were"} already ticked.`));
  if (unsure.length) {
    parts.push(el("p", { class: "small" }, el("strong", {}, "Not sure about these. "), "Tap any you really have:"),
      el("div", { class: "maybe-list" }, unsure.map((m) => el("button", {
        class: "chip", type: "button", title: `Read as "${m.read}"`, "data-fk": "maybe:" + m.name,
        onclick: () => { setHave(state.user, cat.id, m.name, true); saveUser(); render(); },
      }, "＋ " + m.name))));
  }
  if (!n && !r.already && !unsure.length) {
    parts.push(el("p", { class: "small" }, `No ${cat.noun[0]} names could be read. Try full-size screenshots of the ${cat.label} pages where the names are visible — undiscovered "???" entries can't be identified.`));
  }
  if (r.failed) parts.push(el("p", { class: "small error" }, `${r.failed} image${r.failed === 1 ? "" : "s"} couldn't be read.`));
  parts.push(el("p", { class: "tiny muted" }, "Anything not listed here was left as it was. Tick the rest yourself in the list."));
  box.replaceChildren(...parts);
}

function drawScan() {
  const cat = currentCat(), tipShown = !state.user.seen?.scanTip;
  $("#scan-tip").hidden = !tipShown;
  $("#scan-btn").hidden = tipShown; // one way in at a time: the tip, or the button once the tip is closed
  $("#scan-tip-text").textContent = `Tick ${cat.noun[1]} from your Omnidex screenshots.`;
  $("#scan-intro").textContent = `Pick screenshots of your ${cat.label} pages in the Omnidex. Names that can be read clearly are ticked for you, and anything uncertain is left for you to check. Screenshots stay on this device.`;
  $("#scan-pick").classList.toggle("busy", state.scanning);
  $("#scan-files").disabled = state.scanning;
  drawStatus();
  drawResult();
}

/** Close the tip for good (for this user): it folds away and the Scan button takes its place. */
function closeTip() {
  const tip = $("#scan-tip");
  markSeen(state.user, "scanTip");
  saveUser();
  tip.style.height = tip.offsetHeight + "px"; // fold from its real height…
  void tip.offsetHeight;
  tip.classList.add("closing");
  tip.style.height = "0px"; // …down to nothing
  later(TIP_OUT, () => {
    tip.classList.remove("closing");
    tip.style.height = "";
    render();
    const btn = $("#scan-btn");
    btn.classList.add("appear");
    setTimeout(() => btn.classList.remove("appear"), 600);
    btn.focus({ preventScroll: true });
    toast("Scan screenshots any time with the Scan button");
  });
}

/** Let screenshots be dropped onto a box (desktop browsers). */
function acceptDrops(zone) {
  let depth = 0; // dragenter / dragleave also fire for the box's children
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
  const clear = () => { depth = 0; zone.classList.remove("dragover"); };
  zone.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; zone.classList.add("dragover"); });
  zone.addEventListener("dragover", (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; });
  zone.addEventListener("dragleave", () => { if (--depth <= 0) clear(); });
  zone.addEventListener("drop", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    clear();
    if (state.scanning) return;
    const images = [...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"));
    if (images.length) scanFiles(images);
    else showProblem("Those aren't pictures. Drop screenshots (PNG, JPG or WebP).");
  });
}

export function initScan() {
  $("#scan-tip-open").addEventListener("click", openScan);
  $("#scan-tip-close").addEventListener("click", closeTip);
  $("#scan-btn").addEventListener("click", openScan);
  $("#scan-files").addEventListener("change", (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (files.length) scanFiles(files);
  });
  acceptDrops($("#scan-tip"));
  acceptDrops($("#scan-drop"));
  addRenderer(drawScan);
}
