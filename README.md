# Petit Planet Daily Tracker

A cosy, unofficial daily checklist for *Petit Planet*.

- **Username, no password** – type a name and your progress is saved under it.
- **Resets every day at 06:00 GMT+8** (22:00 UTC), with a live countdown.
- Daily tasks, a once-a-day check for each neighbour, and your own custom tasks.
- Hide tasks you don't care about (**Edit list**), hide finished ones, and keep a completion streak.
- **Move to another device** gives a code you paste on another phone/computer.

## How saving works

It's a static site, so progress is stored in the visitor's browser (`localStorage`), keyed by username.
The same username on a different device starts empty until you use the transfer code.
Several people can use the same browser with different usernames.

## Editing the task list

All tasks and neighbours live in [`tasks.js`](tasks.js). Add, reword or remove items there.
Keep each `id` unique and don't reuse old ones. Seasonal tasks can take `until: "YYYY-MM-DD"` to disappear after the event.

## Deploying

1. Push this folder to a GitHub repo (branch `main`).
2. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The included workflow (`.github/workflows/pages.yml`) publishes on every push.
   The site appears at `https://<username>.github.io/<repo>/`.

No build step, no dependencies — plain HTML, CSS and JavaScript.

---

Unofficial fan-made tool, not affiliated with HoYoverse / COGNOSPHERE.
Task list adapted from the community site ぷちぷら図鑑 (ram1x7.github.io/petitplalist).
