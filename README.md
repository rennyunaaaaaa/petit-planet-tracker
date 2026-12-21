# Petit Planet Daily Tracker

A cosy, unofficial daily checklist for *Petit Planet*.

- **Username, no password** – type a name and your progress is saved under it.
- **Resets every day at 06:00 GMT+8** (22:00 UTC), with a live countdown.
- Daily tasks, a once-a-day check for each neighbour, and your own custom tasks.
- Hide tasks you don't care about (**Edit list**), hide finished ones, and keep a completion streak.
- **Move to another device** gives a code you paste on another phone/computer.
- **Omnidex tab** – a checklist of all 317 creatures. Upload screenshots of your Omnidex and the creatures
  whose names can be read are ticked for you; anything uncertain is left unticked (close matches are offered
  as suggestions). Tick the rest by hand. Saved per username, never reset.

## How saving works

It's a static site, so progress is stored in the visitor's browser (`localStorage`), keyed by username.
The same username on a different device starts empty until you use the transfer code.
Several people can use the same browser with different usernames.

## How screenshot scanning works

Text recognition runs in the visitor's browser with [Tesseract.js](https://github.com/naptha/tesseract.js),
loaded from a CDN the first time someone scans (about 10 MB, then cached). Screenshots are never uploaded anywhere.
A creature is ticked only when its full name is read exactly (on one line, or wrapped onto the next).
Undiscovered `???` entries can't be identified and stay unticked. Scanning never unticks anything.

## Editing the task list

All tasks and neighbours live in [`tasks.js`](tasks.js). Add, reword or remove items there.
Keep each `id` unique and don't reuse old ones. Seasonal tasks can take `until: "YYYY-MM-DD"` to disappear after the event.

The creature list lives in [`creatures.js`](creatures.js), compiled from community sites for version 1.0.
Use the exact in-game spelling (it's what screenshots are matched against). If you correct a name, add
`"Old Name": "New Name"` to `PP_CREATURES_RENAMED` so players keep their ticks.

## Deploying

1. Push this folder to a GitHub repo (branch `main`).
2. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The included workflow (`.github/workflows/pages.yml`) publishes on every push.
   The site appears at `https://<username>.github.io/<repo>/`.

No build step, no dependencies — plain HTML, CSS and JavaScript.

---

Unofficial fan-made tool, not affiliated with HoYoverse / COGNOSPHERE.
Task list adapted from the community site ぷちぷら図鑑 (ram1x7.github.io/petitplalist).
