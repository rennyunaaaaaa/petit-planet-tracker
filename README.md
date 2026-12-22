# Petit Planet Daily Tracker

A cosy, unofficial daily checklist for *Petit Planet*.

- **Username, no password** – type a name and your progress is saved under it.
- **Resets every day at 06:00 server time**, with a live countdown. Pick your server (America UTC−5, Europe UTC+1,
  Asia UTC+8, TW/HK/MO UTC+8); it's guessed from your time zone the first time and saved per username.
- Daily tasks, a once-a-day check for each neighbour, and your own custom tasks.
- Hide tasks you don't care about (**Edit list**), hide finished ones, and keep a completion streak.
- **Not today** – tap the moon on a task you can't do today (say, no snow for snowmen) and it drops out of
  today's total, so it won't break your streak. It's back after the next reset.
- Ticked something by mistake? When a tick makes an item disappear (a filter or *Hide finished*), an **Undo**
  appears for a few seconds. Scans can be undone the same way.
- **Profile menu** (your name and picture, top right) holds Change profile picture, Move to another device
  (a code you paste on another phone/computer) and Switch user. It floats with you as you scroll. Importing a
  code asks first, because it replaces that username's progress.
- **Fits any screen** – on computers the progress ring and tabs sit in a sidebar and the daily cards use two
  columns when there's room; on phones it's a single column.
- **Display settings** – the floating gear at the top left: choose a light or dark theme and reduced or full motion.
  Auto follows your device's own settings. On phones the Daily / Omnidex switch floats at the top too.
- **Profile picture** – upload any PNG, JPG, WebP or GIF, then drag and zoom to crop it to a square (saved at
  256 × 256). There's a step-by-step guide for dressing up your resident in
  [Outfit Studio](https://petitplanetdex.com/tools/outfit-studio) and downloading the picture. The picture is saved in
  this browser and travels with the transfer code. Change it from the menu under your name, top right.
- **Omnidex tab** – checklists for each Omnidex category, each on its own tab: Creatures (317, sorted by
  area: Hexia, Taffeh, both, or the Season of Snowfall islet), Plants (flowers and crop forms), Dishes,
  Furniture, Clothing and Miscellaneous items. Upload screenshots of an Omnidex category and the names that
  can be read are ticked for you; anything uncertain is left unticked (close matches are offered as
  suggestions). Tick the rest by hand. Saved per username, never reset.
  Drag screenshots onto the scan box on a computer. Search also tells you if a name is in another category
  ("Found in Miscellaneous"), and in long lists the headings stay at the top, with a back-to-top button.

## How saving works

It's a static site, so progress is stored in the visitor's browser (`localStorage`), keyed by username.
The same username on a different device starts empty until you use the transfer code.
Several people can use the same browser with different usernames.

## How screenshot scanning works

Text recognition runs in the visitor's browser with [Tesseract.js](https://github.com/naptha/tesseract.js),
loaded from a CDN the first time someone scans (about 10 MB, then cached). Screenshots are never uploaded anywhere.
An entry is ticked only when its full name is read exactly (on one line, or wrapped onto the next).
Undiscovered `???` entries can't be identified and stay unticked. Scanning never unticks anything.

## Editing the task list

All tasks and neighbours live in [`tasks.js`](tasks.js). Add, reword or remove items there.
Keep each `id` unique and don't reuse old ones. Seasonal tasks can take `until: "YYYY-MM-DD"` to disappear after the event.

The Omnidex lists live in [`omnidex.js`](omnidex.js), compiled from the item data published by
[petitplanetdex.com](https://petitplanetdex.com) (game version 1.0.0). Each tab has sections (e.g. an area)
holding groups of names. Use the exact in-game spelling (it's what screenshots are matched against). If you
correct a name, add `"Old Name": "New Name"` to that tab in `PP_OMNIDEX_RENAMED` so players keep their ticks.

## Deploying

1. Push this folder to a GitHub repo (branch `main`).
2. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The included workflow (`.github/workflows/pages.yml`) publishes on every push.
   The site appears at `https://<username>.github.io/<repo>/`.

No build step, no dependencies — plain HTML, CSS and JavaScript.

---

Unofficial fan-made tool, not affiliated with HoYoverse / COGNOSPHERE.
Task list adapted from the community site ぷちぷら図鑑 (ram1x7.github.io/petitplalist).
