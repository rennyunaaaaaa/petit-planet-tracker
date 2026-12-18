// Daily task list for Petit Planet.
// Edit this file to add, remove or reword tasks — the app picks changes up automatically.
// `id` must stay unique and should never be reused (saved progress is keyed by it).
// Optional `until`: "YYYY-MM-DD" — the task hides itself after that date (for seasonal events).

window.PP_TASKS = [
  {
    group: "Log in",
    items: [
      { id: "login", label: "Claim login rewards", hint: "Event Center, e.g. \"7 Cups of Tea Under the Tree\"" },
      { id: "hoyolab", label: "Check in on HoYoLAB", hint: "Outside the game — HoYoLAB app or website" },
    ],
  },
  {
    group: "Trails & story",
    items: [
      { id: "lumie-trail", label: "Do one lap of the Lumie Trail dailies", hint: "Your first lap gives a Luca sprout" },
      { id: "snow-trail", label: "Progress the Snow-Viewing Season daily trail", hint: "Collect Snowspring Archibo", until: "2027-02-21" },
      { id: "main-story", label: "Progress the main memo story", hint: "Play any new chapters that are out" },
      { id: "quiz", label: "Answer Morus's knowledge quiz", hint: "Once a day — a correct answer gives 1 Omni Ticket" },
    ],
  },
  {
    group: "Farm & home",
    items: [
      { id: "water", label: "Water your crops and flowers", hint: "Also cross-breed flowers and tend giant / dream crops" },
      { id: "sell-crops", label: "Sell crops at the produce market", hint: "Buying prices change every day" },
      { id: "wood-stone", label: "Chop trees and mine rocks", hint: "Wood and stone are used for furniture" },
      { id: "stars", label: "Collect falling stars and drift stars", hint: "Falling stars: 3–5 a day from the sky (bug net). Drift stars: 1–3 a day on the beach" },
      { id: "snowman", label: "Build snowmen", hint: "Only on days your planet has snow — up to 3 a day", until: "2027-02-21" },
    ],
  },
  {
    group: "Shops & cooking",
    items: [
      { id: "glenmart", label: "Check Glenmart's daily stock", hint: "Crop seeds are sold here too" },
      { id: "star-anchor", label: "Buy Star Anchors at the Lumie Teleshop", hint: "Under \"Travel goods\" in the daily stock — up to 3 a day" },
      { id: "daily-outfit", label: "Check the Lumie Teleshop daily outfit", hint: "The outfit changes every day" },
      { id: "market-jelly", label: "Collect Market Jelly at the Star Market", hint: "Up to 80 a day" },
      { id: "hat-ticket", label: "Redeem your free Magical Hat Ticket", hint: "Star Market exchange — spin the Magical Hat roulette" },
      { id: "star-orders", label: "Deliver dishes for Star Orders", hint: "There's a daily limit on orders" },
      { id: "cooking", label: "Cook to raise your mastery", hint: "Repeating a dish raises its mastery and sell price" },
    ],
  },
];

// Neighbours you can talk to / give a gift once a day each.
window.PP_NEIGHBOURS = [
  "Yunka", "Isaki", "Dojero", "Maana", "Hoyui",
  "Harpeno", "Saphir", "Tika", "Madeline", "Rivera",
];
