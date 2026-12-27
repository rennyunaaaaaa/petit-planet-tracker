# Petit Planet Daily Tracker

A cosy, unofficial daily checklist and Omnidex tracker for *Petit Planet*.

## Daily list

- **Username, no password**: type a name and your progress is saved under it.
- **Resets every day at 06:00 server time**, with a live countdown. Pick your server (America UTC−5, Europe UTC+1,
  Asia UTC+8, TW/HK/MO UTC+8); it's guessed from your time zone the first time and saved per username.
- Daily tasks, a once-a-day check for each neighbour, and your own custom tasks.
- **Neighbour info**: the **Info** button under a neighbour opens their favourite, liked and disliked gifts, birthday and daily
  routine, signature recipe, and every Bond level with the quest that reaches it and what it unlocks. Each neighbour's
  info opens with their official splash art (a neighbour without art gets their icon instead); those featured on the
  official website (Medowlyn, Heyu, Rebella) also show their job and quote.
- Hide tasks you don't care about (**Edit list**), hide finished ones, and keep a completion streak.
  Finish the whole list and the ring lights up, with a few shooting stars across the sky.
- **Not today**: tap the moon on a task or neighbour you can't get to today (say, no snow for snowmen) and it
  drops out of today's total, so it won't break your streak. It's back after the next reset.
- Ticked something by mistake? When a tick makes an item disappear (a filter or *Hide finished*), an **Undo**
  appears for a few seconds. Scans can be undone the same way.

## Omnidex

- Checklists for each Omnidex category, each on its own tab: Creatures (317, sorted by area: Hexia, Taffeh, both,
  or the Season of Snowfall islet), Plants (flowers and crop forms), Dishes, Furniture, Clothing and
  Miscellaneous items. Saved per username, never reset.
- **Dish recipes**: tap a dish's name to see what it's cooked in, its energy and effect, the ingredients each slot
  takes (and whether it needs a Purple or Gold ingredient), and how you learn the recipe. The box in the recipe
  ticks the same dish as the box in the list.
- **Details for everything else**: tap a name for more. Creatures show rarity, area, time, season, habitat and
  weather, with a second tick for the **Radiant** variant. Flowers show rarity and every crossbreed that makes or
  uses them (Teal Mooncycle Rose + Teal Mooncycle Rose = Cream Mooncycle Rose). Furniture shows where to get it,
  its price, crafting recipe and how to get its Inspo Card. Clothing shows where to buy it (Glenn's Goods, Loomix
  Mart, the Starsea Call gacha…) and its price. Purple and Gold creatures and flowers have their names in that colour, after a small dot.
- **Out now** (Creatures): set your planet's season, time of day and weather, and see the creatures you still need
  that are out in those conditions. The game gives each planet its own conditions, so you set them rather than the
  page guessing from the clock; they're saved with your progress. Islet-only creatures are left out.
- **Rarity** (Creatures and Plants): show only Gold, Purple, Blue (flowers only) or White (Common) names, on top of
  All / Missing / Have / Out now and search. Picking one opens every group, so the matches show straight away.
- **Search** forgives typos ("chiar" finds chairs) and tells you if a name is in another category
  ("Found in Miscellaneous"). In long lists the headings stay at the top, with a back-to-top button.
- **Scan screenshots**: pick (or, on a computer, drop) screenshots of an Omnidex category and the names that can
  be read are ticked for you. Anything uncertain is left unticked, with close matches offered as suggestions.
  The tip above the list can be closed; the **Scan** button next to the search box opens the scanner any time.

## Profile and display

- **Profile menu** (your name and picture, top right) holds Change profile picture, Back up or move to another
  device (a code you paste on another phone or computer), Add to Home Screen and Switch user. Importing a code
  asks first, because it replaces that username's progress. Every two weeks or so, once there's progress worth
  keeping, a toast suggests copying a fresh backup code. The welcome screen also takes a code (**Have a code from
  another device?**), so a new device can open with your progress without making a username first.
- **Add to Home Screen**: the tracker installs like an app (its own icon, full screen, works offline). Chrome and
  Edge get their own install prompt from the menu item; Safari has none a page can open, so it shows the steps
  (Share → Add to Home Screen). On iPhone and iPad the Home Screen app has its own storage, apart from Safari, so
  the steps start with copying your code and end with importing it in the new app.
- **Profile picture**: upload any PNG, JPG, WebP or GIF, then drag and zoom to crop it to a square (saved at
  256 × 256). There's a step-by-step guide for dressing up your resident in
  [Outfit Studio](https://petitplanetdex.com/tools/outfit-studio) and downloading the picture. The picture is saved
  in this browser; it isn't part of the transfer code (that keeps the code short), so set it again on a new device.
- **Display settings**: the floating gear at the top left. Choose a light or dark theme and reduced or full motion;
  Auto follows your device's own settings.
- **Fits any screen**: on computers the progress ring and tabs sit in a sidebar and the daily cards use columns
  when there's room; on phones it's a single column and the Daily / Omnidex switch floats at the top.
- **Small surprises** (kept quiet in the page itself): a neighbour wears a party hat on their birthday, and their
  pop-up wishes them happy birthday. Tap the planet in the sky five times and a star flies across to catch, which
  ticks Collect Shooting Stars. A glow rises through the sky if the page is open at the reset. Finishing a 7, 30,
  50, 100, 200 or 365-day streak turns the ring gold for the day. Once a season is picked in Out now, the sky
  shows the planet's season (snow, petals or fireflies). Nothing moves when motion is reduced.

## How saving works

It's a static site, so progress is stored in the visitor's browser (`localStorage`), keyed by username.
The same username on a different device starts empty until you use the transfer code.
Several people can use the same browser with different usernames. Browsers can clear a site's storage (Safari
does after about a week without a visit, unless the site is on the Home Screen), which is why the backup
reminder exists.

[`sw.js`](sw.js) is a service worker that keeps a copy of the page, its code and pictures so it opens offline.
The page and code are fetched fresh whenever there's a connection, so a deploy shows straight away; pictures and
fonts come from the copy first. When adding a new file under `js/` or `data/`, add it to `SHELL` in `sw.js`, and
bump `CACHE` (`pptracker-v2`, …) if a picture is replaced under the same name.
[`manifest.webmanifest`](manifest.webmanifest) and `img/app/` (icons drawn from the site's planet logo, from
`img/app/icon.svg`) make it installable.

## How screenshot scanning works

Text recognition runs in the visitor's browser with [Tesseract.js](https://github.com/naptha/tesseract.js),
loaded from a CDN the first time someone scans (about 10 MB, then cached). Screenshots are never uploaded anywhere.
An entry is ticked only when its full name is read exactly (on one line, or wrapped onto the next).
Undiscovered `???` entries can't be identified and stay unticked. Scanning never unticks anything.

## Editing the lists

The data lives in [`data/`](data/):

- [`data/codebook.js`](data/codebook.js): the fixed order transfer codes use, one bit per task, neighbour and
  Omnidex entry. **Append only**: when you add a task, neighbour or item, add it to the end of its list here
  too (never reorder or delete), so codes made before the change still line up. Anything missing still works,
  sorted after the listed ones, but listing it keeps older codes valid as more items arrive.
- [`data/tasks.js`](data/tasks.js): the daily tasks and neighbours. Add, reword or remove items there. Keep each
  `id` unique and don't reuse old ones. Seasonal tasks can take `until: "YYYY-MM-DD"` to disappear after the event.
  If you rename a neighbour, add `"Old": "New"` to `RENAMED_NEIGHBOURS` so players keep their ticks.
- [`data/omnidex.js`](data/omnidex.js): the Omnidex lists, compiled from the item data published by
  [petitplanetdex.com](https://petitplanetdex.com) (game version 1.0.0). Each tab has sections (e.g. an area) holding
  groups of names. Use the exact in-game spelling (it's what screenshots are matched against). If you correct a
  name, add `"Old Name": "New Name"` to that tab in `OMNIDEX_RENAMED` so players keep their ticks.
- [`data/recipes.js`](data/recipes.js): one entry per dish, keyed by the same name as in `omnidex.js`. `slots` lists
  what each ingredient slot takes (`"Potato (Purple)"` needs that tier); `level`, `free` (Free Cooking) or `from`
  (a neighbour) says how the recipe is learned. Facts gathered from petitplanetdex.com's recipe pages, which each
  dish links back to.
- [`data/details.js`](data/details.js) (creature spawns, flower rarity and crossbreeds),
  [`data/furniture.js`](data/furniture.js), [`data/clothing.js`](data/clothing.js) and
  [`data/neighbours.js`](data/neighbours.js): facts for the info dialog, from petitplanetdex.com's item data.
  Furniture and clothing are only downloaded the first time a player opens one.
- [`img/neighbours/`](img/neighbours/): official neighbour splash art, each trimmed to its artwork and centred
  on a 560×560 WebP (50–95 KB), loaded only when that neighbour's info opens. It's used under HoYoverse's Petit Planet fan creation
  rules: non-commercial only, with the copyright notice in the footer, and only for released neighbours. To add
  one, save the WebP there and add the neighbour to `NEIGHBOUR_ART` in `js/info.js` with a tint (and a job and
  quote, if the official site has them).
  Keep the site free of ads and donations while it uses official art.
  `img/icon/` holds each neighbour's in-game head icon (`<name>-icon.webp`, lowercase). The icons show
  on the daily list's neighbour tiles, and as the pop-up banner for neighbours without official art. A new
  neighbour needs its name added to `ICONS` in `js/info.js`; without an icon, its tile shows its initial.

## Code

Plain HTML, CSS and JavaScript with no build step and no dependencies. [`index.html`](index.html) loads
[`js/main.js`](js/main.js) as an ES module, which starts each part of the page:

| File | What it does |
| --- | --- |
| `js/state.js` | Shared state and `render()`, which redraws every part that registered with `addRenderer` |
| `js/store.js`, `js/user.js` | `localStorage` keys, and each user's saved progress, day rollover, totals and streak |
| `js/time.js`, `js/clock.js` | Servers, reset times, the countdown and the server picker |
| `js/daily.js`, `js/columns.js` | The daily list, neighbours, your own tasks and the progress ring; sharing the cards out into even columns |
| `js/dex.js`, `js/dish.js`, `js/info.js` | The Omnidex lists and search; the dish recipe dialog; the info dialog for creatures, flowers, furniture, clothing and neighbours |
| `js/scan.js`, `js/scanner.js` | The scan tip and dialog; text recognition and name matching |
| `js/nav.js`, `js/layout.js` | Welcome screen, Daily / Omnidex switch, page sizing and scroll effects |
| `js/profile.js`, `js/avatar.js`, `js/transfer.js`, `js/code.js` | Profile menu, profile picture and crop, the transfer dialog and backup reminder; making and reading short transfer codes |
| `js/install.js`, `sw.js` | Add to Home Screen (install prompt or Safari steps); the offline copy |
| `js/prefs.js`, `js/switches.js`, `js/sky.js` | Display settings, sliding switch highlights, the animated sky |
| `js/fun.js` | Birthdays, the planet's catchable star, the sunrise at the reset and streak milestones |
| `js/ui.js`, `js/dom.js` | Toasts, dialogs, menus, focus keeping; small DOM helpers |

[`style.css`](style.css) is split into numbered sections, listed at the top of the file.

### Running it locally

ES modules don't load from `file://`, so serve the folder, for example with `python -m http.server 8000`, and open
<http://localhost:8000>.

## Deploying

1. Push this folder to a GitHub repo (branch `main`).
2. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The included workflow (`.github/workflows/pages.yml`) publishes on every push.
   The site appears at `https://<username>.github.io/<repo>/`.

---

Unofficial fan-made tool, not affiliated with HoYoverse / COGNOSPHERE.
Task list adapted from the community site ぷちぷら図鑑 (ram1x7.github.io/petitplalist).
Omnidex lists and recipe facts from [petitplanetdex.com](https://petitplanetdex.com).
