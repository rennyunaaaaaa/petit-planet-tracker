// Moving to another device: a short code holding this user's progress to copy (js/code.js), and a box
// to paste one into. Pasting a code checks it first and asks before replacing anything. Older, long codes
// (the whole save as base64 JSON, with the picture) still paste in.
import { $, el } from "./dom.js";
import { state, render } from "./state.js";
import { normalise } from "./store.js";
import { blankUser, ensureServer, migrateNames, rollDay, saveUser } from "./user.js";
import { toast, openDialog, closeDialog } from "./ui.js";
import { saveAvatar, isAvatarData } from "./avatar.js";
import { tick } from "./clock.js";
import { dayKey } from "./time.js";
import { makeCode, readCode } from "./code.js";

// A nudge to copy a backup code now and then: browsers can clear a site's storage (Safari does
// after about a week without a visit), and the code is the only copy kept anywhere else.
const REMIND_DAYS = 14;
const daysSince = (day) => (Date.parse(dayKey()) - Date.parse(day)) / 864e5;
const hasProgress = (u) => Object.keys(u.history).length >= 3
  || Object.values({ ...u.omni, dex: u.dex }).some((have) => have && Object.keys(have).length >= 5);

/** Called after a user opens the tracker. Asks at most once every two weeks, and never on day one. */
export function remindBackup() {
  const u = state.user;
  if (!u) return;
  if (!u.backedUp) { u.backedUp = dayKey(); saveUser(); return; }
  if (daysSince(u.backedUp) < REMIND_DAYS || !hasProgress(u)) return;
  u.backedUp = dayKey(); // asked; next time is two weeks on, whatever they choose
  saveUser();
  toast("Keep a backup code in case this browser clears your progress", { label: "Back up", fn: openBackup });
}

const BAD_CODE = "That code doesn't look right — copy the whole thing and try again.";
// Codes from before short codes: base64 JSON, { app: "pptracker", user, avatar? }. They start "eyJ".
const isOldCode = (code) => code.trim().startsWith("eyJ");
const decodeOld = (code) => JSON.parse(decodeURIComponent(escape(atob(code.trim()))));

export function openBackup() {
  const box = $("#backup-code");
  box.value = "";
  makeCode(state.user).then((code) => { box.value = code; }, () => { box.value = "This browser can't make a code. Try updating it."; });
  $("#import-code").value = "";
  showError("");
  cancelImport();
  openDialog($("#backup"));
}

function showError(msg) {
  const box = $("#import-error");
  box.textContent = msg;
  box.hidden = !msg;
}

// The first press checks the code and asks; "Replace progress" then does it.
let pending = null;
function cancelImport() {
  pending = null;
  $("#import-confirm").hidden = true;
  $("#do-import").hidden = false;
}

async function checkCode() {
  showError("");
  let data;
  const code = $("#import-code").value;
  try {
    if (!code.trim()) throw new Error();
    if (isOldCode(code)) {
      data = decodeOld(code);
      if (data.app !== "pptracker" || !data.user || typeof data.user !== "object") throw new Error();
      if (data.avatar != null && !isAvatarData(data.avatar)) throw new Error();
    } else {
      data = await readCode(code);
    }
  } catch {
    return showError(BAD_CODE);
  }
  pending = data;
  const name = state.user.name, from = typeof data.user.name === "string" ? data.user.name.trim() : "";
  $("#import-confirm-text").replaceChildren(
    "This replaces ", el("strong", {}, name), "'s progress on this device (ticked tasks, streak, Omnidex and your own tasks) with the progress in the code",
    ...(from && normalise(from) !== normalise(name) ? [", which came from ", el("strong", {}, from)] : []),
    ". This can't be undone.");
  $("#do-import").hidden = true;
  $("#import-confirm").hidden = false;
  $("#import-replace").focus();
}

function replaceProgress() {
  const data = pending;
  if (!data) return;
  cancelImport();
  try {
    const name = state.user.name; // the progress moves to this username, whatever it was called before
    state.user = Object.assign(blankUser(name), data.user, { name });
    // A code without a picture leaves the current one alone.
    if (data.avatar) {
      try { saveAvatar(name, data.avatar); } catch { showError("Progress imported, but this browser had no room left for the profile picture."); }
    }
    ensureServer(state.user);
    migrateNames(state.user);
    rollDay(state.user);
    saveUser();
    render();
    tick();
    if ($("#import-error").hidden) { closeDialog($("#backup")); toast("Progress imported"); }
  } catch {
    showError(BAD_CODE);
  }
}

export function initTransfer() {
  $("#copy-code").addEventListener("click", async () => {
    const box = $("#backup-code");
    try { await navigator.clipboard.writeText(box.value); } catch { box.select(); document.execCommand?.("copy"); }
    toast("Code copied");
    state.user.backedUp = dayKey();
    saveUser();
  });
  $("#do-import").addEventListener("click", checkCode);
  $("#import-replace").addEventListener("click", replaceProgress);
  $("#import-cancel").addEventListener("click", () => { cancelImport(); $("#do-import").focus(); });
  $("#import-code").addEventListener("input", () => { if (pending) cancelImport(); });
}
