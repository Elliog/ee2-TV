/** What to look for, per farmed mechanic. Broad lines taken from player guides. */

/** Fragment of each tablet modifier, as the game writes it in English. */
export const MODS = {
  effectiveness: "increased effectiveness$",
  rareMonsters: "number of rare monsters",
  monsterRarity: "increased monster rarity",
  itemRarity: "rarity of items found",
  packSize: "increased pack size in map",
  rogueExile: "additional rogue exile",
  randomMod: "additional random modifier",
  waystones: "waystones found",
  depths: "abyssal depths",
  abyssalMods: "abyssal modifiers",
  fourAbysses: "four additional",
  pits: "closed pit, up",
  abyssRares: "spawned from abysses",
  hiveblood: "hiveblood",
  wombgifts: "wombgifts found",
  stabilised: "when stabilised",
  breachRares: "rare breach monsters",
  rerolls: "allow rerolling",
  omens: "to be omens",
  deferCost: "deferring favours",
  rerollCost: "rerolling favours at",
  sacrificed: "monsters sacrificed",
  crystal: "additional crystal",
  splinters: "simulacrum",
  deliriumBoss: "spawn unique bosses",
  mirrorShards: "mirror shards",
  fracturing: "fracturing mirrors",
  strongbox: "buried strongbox",
  remnant: "surpassing chance to contain",
  essence: "additional essence",
} as const;
export type Mod = keyof typeof MODS;

export const WAYSTONE_PROPS = {
  effectiveness: "Monster Effectiveness",
  monsterRarity: "Monster Rarity",
  packSize: "Pack Size",
  dropChance: "Waystone Drop Chance",
} as const;
export type WaystoneProp = keyof typeof WAYSTONE_PROPS;
export type Minimums = Partial<Record<WaystoneProp, number>>;

export interface TabletSlot {
  count: number;
  /** Name in the search: a base, a unique, or "Tablet" for any base. */
  name: string;
  unique?: true;
  /** One group per needed modifier; any modifier of the group will do. */
  must?: Mod[][];
  good?: Mod[];
}

/** The 12 points of each atlas master, in game order: four rows of three. */
export const MASTERS = {
  Jado: [
    "Trove Seekers",
    "In The Wrong Hands",
    "Unexpected Missions",
    "Unforeseen Threats",
    "Mysterious Gifts",
    "Secrets of the Azmeri",
    "Partial Translations",
    "Stolen Relics",
    "Long Days",
    "Keen Appraisal",
    "Untold Histories",
    "Ancient Activations",
  ],
  Doryani: [
    "Stitch the Flesh",
    "Archaic Corruption",
    "Evolutionary Pressure",
    "Improved Calibration",
    "Disengaged Safeties",
    "Careful Procurement",
    "Volatile Connection",
    "Mechanical Guardians",
    "Hidden Patterns",
    "Dam the River",
    "Remnants of Greatness",
    "Head of the Snake",
  ],
  Hilda: [
    "Breeding Season",
    "Mighty Prey",
    "Contagious Carrion",
    "Dangerous Game",
    "Soul Eaters",
    "Will of the Draíocht",
    "Call of the Spirits",
    "Ancient Inscriptions",
    "Lethal Adaptation",
    "Patient Battue",
    "Gutting and Skinning",
    "Claimed Territories",
  ],
} as const;

/** The icons to pick a farm from, and the profiles behind each. */
export const MECHANICS = [
  {
    name: "Ritual",
    icon: "ritual",
    profiles: ["ritual_low", "ritual", "ritual_high"],
  },
  {
    name: "Expedition",
    icon: "expedition",
    profiles: ["expedition", "expedition_easy"],
  },
  { name: "Temple", icon: "temple", profiles: ["temple"] },
  {
    name: "Abyss",
    icon: "abyss",
    profiles: ["abyss_low", "abyss_mid", "abyss_high"],
  },
  {
    name: "Breach",
    icon: "breach",
    profiles: ["breach_hiveblood", "breach_xp"],
  },
  {
    name: "Delirium",
    icon: "delirium",
    profiles: ["delirium", "delirium_200"],
  },
  { name: "Essence", icon: "essence", profiles: ["essence"] },
  { name: null, icon: "tablets", profiles: ["tablets"] },
  { name: null, icon: "rush", profiles: ["rush"] },
];

export const atlasIcon = (name: string) => `/images/atlas/${name}.webp`;

export type Biome = "city" | "desert" | "forest" | "grass" | "mountain";

export interface Profile {
  id: string;
  waystone: { tier: number; mods: number; corrupted?: true; min: Minimums };
  tablets: TabletSlot[];
  master?: { name: keyof typeof MASTERS; nodes: string[] };
  /** Biomes to run, best first. */
  biomes?: Biome[];
  /** Atlas passives with a choice, and which to take (from 1); null when the guide does not say. */
  atlas: Array<[passive: string, option: number | null]>;
}

const ABYSS_EXTRAS: Mod[] = [
  "depths",
  "rareMonsters",
  "monsterRarity",
  "abyssalMods",
  "fourAbysses",
  "rogueExile",
  "abyssRares",
  "randomMod",
  "pits",
];
const ABYSS_TREE: Profile["atlas"] = [
  ["Balance of Power", 3],
  ["Vile Treasures", 2],
  ["Lord of the Pit", null],
];

const RITUAL_TREE: Profile["atlas"] = [
  ["The Chosen Path", 4],
  ["The Journey Ahead", 2],
  ["Nemesis Rising", 1],
  ["Traveller's Woe", 3],
  ["Invigorated Sacrifices", 3],
];
/** What the Ritual budgets share: only the tablets, and the city's fourth, differ. */
const RITUAL: Pick<Profile, "biomes" | "waystone" | "master"> = {
  biomes: ["city"],
  waystone: { tier: 15, mods: 6, corrupted: true, min: { packSize: 20 } },
  master: {
    name: "Jado",
    nodes: [
      "Partial Translations",
      "Unexpected Missions",
      "Mysterious Gifts",
      "Untold Histories",
    ],
  },
};
const FREEDOM_OF_FAITH: TabletSlot = {
  count: 1,
  name: "Freedom of Faith",
  unique: true,
};

export const PROFILES: Profile[] = [
  {
    id: "ritual_low",
    ...RITUAL,
    tablets: [
      FREEDOM_OF_FAITH,
      {
        count: 1,
        name: "Ritual Tablet",
        must: [["omens"]],
        good: ["rerollCost", "deferCost", "sacrificed"],
      },
      {
        count: 1,
        name: "Ritual Tablet",
        must: [["rerollCost", "deferCost"]],
        good: ["sacrificed", "omens"],
      },
    ],
    atlas: RITUAL_TREE,
  },
  {
    id: "ritual",
    ...RITUAL,
    tablets: [
      FREEDOM_OF_FAITH,
      {
        count: 1,
        name: "Ritual Tablet",
        must: [["omens"], ["sacrificed"]],
      },
      {
        count: 1,
        name: "Ritual Tablet",
        must: [["omens"], ["rerollCost"]],
      },
    ],
    atlas: RITUAL_TREE,
  },
  {
    id: "ritual_high",
    ...RITUAL,
    tablets: [
      FREEDOM_OF_FAITH,
      {
        count: 1,
        name: "Ritual Tablet",
        must: [["rerolls"]],
        good: ["omens", "rerollCost", "deferCost", "sacrificed"],
      },
      {
        count: 2,
        name: "Ritual Tablet",
        must: [["omens"], ["sacrificed"]],
      },
    ],
    atlas: [["History of the Precursors", 1], ...RITUAL_TREE],
  },
  {
    id: "expedition",
    biomes: ["desert", "forest"],
    waystone: {
      tier: 15,
      mods: 8,
      corrupted: true,
      min: { effectiveness: 25 },
    },
    tablets: [
      {
        count: 3,
        name: "Irradiated Tablet",
        must: [["randomMod"]],
        good: ["effectiveness", "rareMonsters", "monsterRarity"],
      },
    ],
    master: {
      name: "Doryani",
      nodes: [
        "Evolutionary Pressure",
        "Improved Calibration",
        "Volatile Connection",
        "Stitch the Flesh",
      ],
    },
    atlas: [
      ["The Journey Ahead", 2],
      ["Nemesis Rising", 1],
      ["Desert Mastery", 3],
      ["Cultivate the Sea", 4],
      ["Double or Nothing", 1],
      ["Steady Development", 1],
      ["Calculated Investment", 3],
    ],
  },
  {
    id: "expedition_easy",
    biomes: ["desert", "forest"],
    waystone: { tier: 15, mods: 6, corrupted: true, min: {} },
    tablets: [
      {
        count: 3,
        name: "Irradiated Tablet",
        good: ["rareMonsters", "monsterRarity", "itemRarity"],
      },
    ],
    master: {
      name: "Jado",
      nodes: [
        "Partial Translations",
        "Unexpected Missions",
        "Keen Appraisal",
        "Secrets of the Azmeri",
      ],
    },
    atlas: [
      ["The Journey Ahead", 2],
      ["Nemesis Rising", 2],
    ],
  },
  {
    id: "temple",
    biomes: ["city"],
    waystone: { tier: 11, mods: 6, min: {} },
    tablets: [{ count: 4, name: "Temple Tablet", must: [["crystal"]] }],
    master: {
      name: "Jado",
      nodes: [
        "Unexpected Missions",
        "Unforeseen Threats",
        "Partial Translations",
        "Untold Histories",
      ],
    },
    atlas: [
      ["History of the Precursors", 1],
      ["Forest Mastery", 2],
    ],
  },
  {
    id: "abyss_low",
    biomes: ["desert", "forest", "grass"],
    waystone: {
      tier: 15,
      mods: 8,
      corrupted: true,
      min: { effectiveness: 25 },
    },
    tablets: [
      {
        count: 3,
        name: "Abyss Tablet",
        must: [["depths"]],
        good: ABYSS_EXTRAS.slice(1),
      },
    ],
    master: {
      name: "Doryani",
      nodes: [
        "Stitch the Flesh",
        "Improved Calibration",
        "Disengaged Safeties",
        "Hidden Patterns",
      ],
    },
    atlas: ABYSS_TREE,
  },
  {
    id: "abyss_mid",
    waystone: {
      tier: 15,
      mods: 8,
      corrupted: true,
      min: { monsterRarity: 30 },
    },
    tablets: [
      {
        count: 3,
        name: "Abyss Tablet",
        must: [["rareMonsters"], ["monsterRarity"]],
        good: ABYSS_EXTRAS.filter(
          (m) => m !== "rareMonsters" && m !== "monsterRarity",
        ),
      },
    ],
    master: {
      name: "Jado",
      nodes: [
        "Secrets of the Azmeri",
        "Partial Translations",
        "Stolen Relics",
        "Untold Histories",
      ],
    },
    atlas: ABYSS_TREE,
  },
  {
    id: "abyss_high",
    biomes: ["city"],
    waystone: {
      tier: 15,
      mods: 8,
      corrupted: true,
      min: { monsterRarity: 30 },
    },
    tablets: [
      { count: 1, name: "Unforeseen Consequences", unique: true },
      {
        count: 3,
        name: "Tablet",
        must: [["rogueExile"]],
        good: [
          "itemRarity",
          "effectiveness",
          "monsterRarity",
          "rareMonsters",
          "packSize",
          "randomMod",
        ],
      },
    ],
    master: {
      name: "Hilda",
      nodes: [
        "Breeding Season",
        "Ancient Inscriptions",
        "Dangerous Game",
        "Gutting and Skinning",
      ],
    },
    atlas: [
      ["History of the Precursors", 1],
      ["The Chosen Path", 4],
      ...ABYSS_TREE,
    ],
  },
  {
    id: "breach_hiveblood",
    biomes: ["city"],
    waystone: { tier: 15, mods: 6, min: {} },
    tablets: [
      { count: 4, name: "Breach Tablet", must: [["hiveblood", "wombgifts"]] },
    ],
    master: {
      name: "Jado",
      nodes: [
        "Trove Seekers",
        "Secrets of the Azmeri",
        "Partial Translations",
        "Ancient Activations",
      ],
    },
    atlas: [
      ["History of the Precursors", 1],
      ["Breeding Program", 2],
    ],
  },
  {
    id: "breach_xp",
    waystone: { tier: 15, mods: 6, min: { effectiveness: 20 } },
    tablets: [
      {
        count: 2,
        name: "Breach Tablet",
        must: [["stabilised"]],
        good: ["breachRares", "effectiveness"],
      },
      { count: 1, name: "Wraeclast Besieged", unique: true },
    ],
    master: {
      name: "Doryani",
      nodes: [
        "Evolutionary Pressure",
        "Improved Calibration",
        "Disengaged Safeties",
        "Stitch the Flesh",
      ],
    },
    atlas: [
      ["The Journey Ahead", 2],
      ["Nemesis Rising", 1],
      ["Shape the Chains", 1],
      ["Breeding Program", 1],
      ["Sole Purpose", 2],
    ],
  },
  {
    id: "delirium",
    waystone: { tier: 15, mods: 6, corrupted: true, min: {} },
    tablets: [
      {
        count: 3,
        name: "Delirium Tablet",
        must: [["deliriumBoss", "splinters", "mirrorShards"]],
        good: [
          "monsterRarity",
          "effectiveness",
          "itemRarity",
          "randomMod",
          "rareMonsters",
        ],
      },
    ],
    master: { name: "Doryani", nodes: ["Hidden Patterns"] },
    atlas: [
      ["Recurring Nightmares", 2],
      ["Nemesis Rising", 3],
    ],
  },
  {
    id: "delirium_200",
    waystone: { tier: 15, mods: 6, min: { monsterRarity: 45 } },
    tablets: [
      {
        count: 3,
        name: "Expedition Tablet",
        must: [["strongbox"]],
        good: ["monsterRarity", "rareMonsters"],
      },
    ],
    master: { name: "Hilda", nodes: [] },
    atlas: [["Recurring Nightmares", 2]],
  },
  {
    id: "tablets",
    biomes: ["mountain"],
    waystone: {
      tier: 15,
      mods: 6,
      corrupted: true,
      min: { dropChance: 100, effectiveness: 29 },
    },
    tablets: [
      {
        count: 3,
        name: "Irradiated Tablet",
        must: [["waystones"], ["effectiveness"]],
        good: ["randomMod", "rareMonsters", "monsterRarity", "itemRarity"],
      },
    ],
    master: {
      name: "Jado",
      nodes: [
        "Partial Translations",
        "Unexpected Missions",
        "Unforeseen Threats",
        "Keen Appraisal",
      ],
    },
    atlas: [
      ["Mountain Mastery", 1],
      ["The Journey Ahead", 2],
      ["Nemesis Rising", 1],
      ["Cultivate the Sea", 2],
      ["Steady Development", 2],
    ],
  },
  {
    id: "rush",
    waystone: { tier: 15, mods: 6, min: { effectiveness: 20 } },
    tablets: [
      { count: 1, name: "Abyss Tablet", must: [["depths"]] },
      { count: 1, name: "Expedition Tablet", must: [["remnant"]] },
      { count: 1, name: "Delirium Tablet", must: [["fracturing"]] },
    ],
    master: { name: "Doryani", nodes: ["Hidden Patterns"] },
    atlas: [["Recurring Nightmares", 2]],
  },
  {
    id: "essence",
    waystone: { tier: 1, mods: 3, min: {} },
    tablets: [
      { count: 1, name: "Overseer Tablet", must: [["essence"]] },
      { count: 1, name: "Tablet", must: [["essence"]] },
    ],
    atlas: [
      ["Overlord's Domain", 1],
      ["The Chosen Path", 5],
    ],
  },
];
