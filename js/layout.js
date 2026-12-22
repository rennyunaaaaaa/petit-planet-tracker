// Layout that depends on the screen: the page width, where the reset panel sits, and the buttons
// that float over the page as you scroll.
import { $, reduceMotion } from "./dom.js";
import { closeMenus } from "./ui.js";

const wideMq = matchMedia("(min-width: 1000px)");

/** Fill a 16:9 screen, no wider: on wider screens (like 21:9) only the background stretches. */
function sizePage() {
  const w = Math.max(1280, Math.round((screen.height || 1080) * 16 / 9));
  document.documentElement.style.setProperty("--page-max", w + "px");
}

/** Wide screens show the countdown and server picker in the sidebar; smaller ones in the header. */
function placeClock() {
  const slot = $("#side-clock"), wide = wideMq.matches;
  const home = wide ? slot : $(".sky-inner");
  if ($("#reset").parentElement !== home) {
    closeMenus(); // the server menu would be left pointing at the old spot
    home.append($("#reset"), $("#reset-local"));
  }
  slot.hidden = !wide;
}

// ---------- Floating buttons ----------
function watchScroll() {
  const tabs = $(".tabs"), sky = $(".sky"), toTop = $("#to-top");
  const floating = [$("#settings-btn"), $("#profile-btn")], veil = $("#top-veil");
  const onScroll = () => {
    // Phones and tablets: the Daily / Omnidex switch sticks to the top; it gets a shadow once it floats.
    const stuck = !wideMq.matches && tabs.offsetParent !== null && window.scrollY > 0
      && tabs.getBoundingClientRect().top <= parseFloat(getComputedStyle(tabs).top) + 0.5;
    tabs.classList.toggle("stuck", stuck);
    // Past the sky, the settings and profile buttons turn solid so they stay readable over the cards.
    const overPage = window.scrollY > sky.offsetHeight - 110;
    floating.forEach((b) => b.classList.toggle("over-page", overPage));
    veil.classList.toggle("show", overPage);
    // Back to top shows once you're well down a long list.
    const far = window.scrollY > window.innerHeight * 1.5;
    toTop.classList.toggle("show", far);
    document.body.classList.toggle("top-shown", far);
  };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  onScroll();
}

export function initLayout() {
  sizePage();
  placeClock();
  addEventListener("resize", sizePage);
  wideMq.addEventListener("change", placeClock);
  watchScroll();
  $("#to-top").addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reduceMotion() ? "auto" : "smooth" });
    $('.tab[aria-selected="true"]')?.focus({ preventScroll: true });
  });
}
