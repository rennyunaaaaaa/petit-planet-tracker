// Daily task list for Petit Planet.
// Edit this file to add, remove or reword tasks — the app picks changes up automatically.
// `id` must stay unique and should never be reused (saved progress is keyed by it).
// Optional `until`: "YYYY-MM-DD" — the task hides itself after that date (for seasonal events).

export const TASKS = [
  {
    group: "Log in",
    items: [
      { id: "login", label: "Claim login rewards", hint: "Event Center, e.g. \"Seven Cups of Tea Beneath the Boughs\"" },
      { id: "hoyolab", label: "Check in on HoYoLAB", hint: "Outside the game — HoYoLAB app or website",
        link: { label: "Check In", url: "https://www.hoyolab.com/circles/10", title: "The Petit Planet channel on HoYoLAB: press Check In there. Needs a HoYoLAB login." } },
    ],
  },
  {
    group: "Footprints & story",
    items: [
      { id: "lumie-trail", label: "Walk a lap of Daily Footprints", hint: "Your first lap gives 400 Footprints and 25 Lucasprouts" },
      { id: "starsea-voyage", label: "Go on a Starsea Voyage", hint: "Uses a Star Anchor — find the wandering star on an island for a daily Sea Whistle" },
      { id: "snow-trail", label: "Progress the Season of Snowfall story", hint: "Collect Snowspring Archiboo", until: "2027-02-21" },
      { id: "main-story", label: "Progress the Main Memo", hint: "Play any new chapters that are out" },
      { id: "quiz", label: "Answer Mors's quiz at the Omni-Gallery", hint: "Once a day — a correct answer gives 1 Omni-Voucher" },
    ],
  },
  {
    group: "Farm & home",
    items: [
      { id: "water", label: "Water your crops and flowers", hint: "Also cross-breed flowers and tend giant / dream crops" },
      { id: "sell-crops", label: "Sell crops at the Greenmarket", hint: "Buying prices update at 12:00 and 20:00 server time",
        link: { label: "Starmigo Market", url: "https://hoyo.link/AdzZrKdB8", title: "HoYoverse's official tool for finding the planet paying most for crops today. Needs a HoYoLAB login." } },
      { id: "wood-stone", label: "Chop trees and mine rocks", hint: "Wood, stone and ore are used for furniture" },
      { id: "stars", label: "Collect Shooting Stars and Drifting Stars", hint: "Shooting Stars: 3–5 a day from the sky (bug net). Drifting Stars: 1–3 a day on the beach" },
      { id: "snowman", label: "Build snowmen", hint: "Only on days your planet has snow — up to 3 a day", until: "2027-02-21" },
    ],
  },
  {
    group: "Shops & cooking",
    items: [
      { id: "glenmart", label: "Check Glenn's Goods", hint: "Glenn's daily stock — crop seeds are sold here too" },
      { id: "star-anchor", label: "Buy Star Anchors at Loomix Mart", hint: "\"Daily New\" tab, under Travel Supplies — up to 3 a day" },
      { id: "daily-outfit", label: "Check Loomix Mart's Daily Styles", hint: "The outfit changes every day" },
      { id: "market-jelly", label: "Collect Bazaar Jelly at the Galactic Bazaar", hint: "Up to 80 a day, shared across Bazaar events" },
      { id: "hat-ticket", label: "Spin the Hat-Trick Magic Wheel", hint: "Use your free daily spin" },
      { id: "star-orders", label: "Deliver StarDash orders", hint: "Earns Dough — there's a daily order limit" },
      { id: "cooking", label: "Cook to raise your Cooking Proficiency", hint: "Up to 5 servings of each dish count per day" },
    ],
  },
];

// Neighbours you can talk to / give a gift once a day each (official English names).
export const NEIGHBOURS = [
  "Yunguo", "Isaki", "Dorjelang", "Manna", "Heyu",
  "Harpeno", "Msafiri", "Tika", "Medowlyn", "Rebella",
];

// Old neighbour name → new name, so saved ticks and hidden settings carry over after a rename.
export const RENAMED_NEIGHBOURS = {
  Yunka: "Yunguo", Dojero: "Dorjelang", Maana: "Manna", Hoyui: "Heyu",
  Saphir: "Msafiri", Madeline: "Medowlyn", Rivera: "Rebella",
};
