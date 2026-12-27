// Lets the tracker open without a connection once it has been added to a Home Screen (or just visited).
// The page and its code are fetched fresh whenever there's a connection, so updates show straight away;
// the copy kept here is only used when the network can't be reached. Pictures and fonts, which don't
// change, come from the copy first. Progress itself is never here: it stays in localStorage.
const CACHE = "pptracker-v1";

const SHELL = [
  "./", "index.html", "style.css", "manifest.webmanifest", "img/app/icon-192.png",
  ...["avatar", "clock", "code", "columns", "daily", "dex", "dish", "dom", "fun", "info", "install", "layout", "main", "nav", "prefs", "profile",
    "scan", "scanner", "sky", "state", "store", "switches", "time", "transfer", "ui", "user"].map((m) => `js/${m}.js`),
  ...["clothing", "codebook", "details", "furniture", "neighbours", "omnidex", "recipes", "tasks"].map((m) => `data/${m}.js`),
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("pptracker-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const keep = (req, res) => {
  if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
  return res;
};

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const fonts = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin !== location.origin && !fonts) return; // the text scanner's library and the like: straight to the network

  if (fonts || url.pathname.includes("/img/")) {
    // Pictures and fonts: the kept copy if there is one, otherwise fetch and keep it.
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => keep(req, res))));
    return;
  }
  // The page and its code: the network first, the kept copy when offline.
  e.respondWith(
    fetch(req).then((res) => keep(req, res))
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then((hit) => hit || (req.mode === "navigate" ? caches.match("index.html") : Response.error()))),
  );
});
