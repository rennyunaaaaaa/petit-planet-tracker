// "Add to Home Screen": the tracker opens like an app, full screen and offline (sw.js keeps a copy).
// Chrome and Edge offer their own install prompt, which the menu item opens; Safari has no prompt a page
// can open, so there the item shows the steps instead. The item is hidden once the tracker runs as an app.
import { $ } from "./dom.js";
import { openDialog, toast } from "./ui.js";
import { state } from "./state.js";
import { makeCode } from "./code.js";
import { saveUser } from "./user.js";
import { dayKey } from "./time.js";

let prompt = null; // the browser's install prompt, when it offers one

export const isInstalled = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); // iPads that ask for the desktop site

export async function openInstall() {
  if (prompt) {
    const p = prompt; prompt = null;
    try { await p.prompt(); await p.userChoice; return; } catch { /* the browser said no: show the steps instead */ }
  }
  $("#install-ios").hidden = !isIOS();
  $("#install-other").hidden = $("#install-other-note").hidden = isIOS();
  openDialog($("#install-dlg"));
}

export function initInstall() {
  const item = $("#menu-install");
  item.hidden = isInstalled();
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt = e; });
  addEventListener("appinstalled", () => { prompt = null; item.hidden = true; });
  // iPhone and iPad: the Home Screen app starts with empty storage, so the steps begin with copying a code.
  $("#install-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(await makeCode(state.user));
      state.user.backedUp = dayKey(); saveUser();
      toast("Code copied: paste it into the Home Screen app");
    } catch { toast("Couldn't copy: use Back up or move to another device instead"); }
  });
}
