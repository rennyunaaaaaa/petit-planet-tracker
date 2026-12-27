// Petit Planet Daily Tracker. This starts every part of the page, then opens the last user's
// tracker, or the welcome screen. Each module's header says what it looks after.
import { store, KEYS, userKey } from "./store.js";
import { state, render } from "./state.js";
import { loadUser } from "./user.js";
import { wireDialogs } from "./ui.js";
import { initPrefs } from "./prefs.js";
import { initSwitches } from "./switches.js";
import { initLayout } from "./layout.js";
import { startSky } from "./sky.js";
import { initClock } from "./clock.js";
import { initNav, enter, showGate } from "./nav.js";
import { initDaily } from "./daily.js";
import { initDex } from "./dex.js";
import { initScan } from "./scan.js";
import { initDish } from "./dish.js";
import { initInfo } from "./info.js";
import { initProfile } from "./profile.js";
import { initAvatar } from "./avatar.js";
import { initTransfer } from "./transfer.js";
import { initInstall } from "./install.js";
import { initFun } from "./fun.js";
import { followPlanetSeason } from "./sky.js";

wireDialogs();
initPrefs();
initSwitches();
initLayout();
startSky();
initClock();
initNav();
initDaily();
initDex();
initScan();
initDish();
initInfo();
initProfile();
initAvatar();
initTransfer();
initInstall();
initFun();
followPlanetSeason();

// Another tab changed this user's progress: load it again.
addEventListener("storage", (e) => {
  if (state.user && e.key === userKey(state.user.name)) { state.user = loadUser(state.user.name); render(); }
});

// Keep a copy of the page so it opens offline, above all once it's on a Home Screen (sw.js).
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

const last = store.get(KEYS.last);
if (last) enter(last); else showGate();
