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

export interface Profile {
  id: string;
  waystone: { tier: number; mods: number; corrupted?: true; min: Minimums };
  tablets: TabletSlot[];
  master?: { name: "Jado" | "Doryani" | "Hilda"; nodes: string[] };
  /** Atlas passives with a choice, and the choice to take. */
  atlas: Array<[passive: string, choice: string]>;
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
  ["Balance of Power", "Ulaman"],
  ["Vile Treasures", "Omens"],
  ["Lord of the Pit", "Agitation"],
];

export const PROFILES: Profile[] = [
  {
    id: "ritual",
    waystone: { tier: 15, mods: 6, corrupted: true, min: { packSize: 20 } },
    tablets: [
      { count: 1, name: "Freedom of Faith", unique: true },
      {
        count: 1,
        name: "Ritual Tablet",
        must: [["rerolls"]],
        good: ["omens", "deferCost", "rerollCost", "sacrificed"],
      },
      {
        count: 2,
        name: "Ritual Tablet",
        must: [["deferCost", "rerollCost"]],
        good: ["omens", "sacrificed", "rerolls"],
      },
    ],
    master: {
      name: "Jado",
      nodes: [
        "Partial Translations",
        "Unexpected Missions",
        "Mysterious Gifts",
        "Untold Histories",
      ],
    },
    atlas: [
      ["History of the Precursors", "Cartography"],
      ["The Chosen Path", "Rogue Exiles"],
      ["The Journey Ahead", "Effectiveness"],
      ["Nemesis Rising", "Effectiveness"],
      ["Traveller's Woe", "Tainted"],
      ["Invigorated Sacrifices", "Attrition"],
    ],
  },
  {
    id: "expedition",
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
      ["The Journey Ahead", "Effectiveness"],
      ["Nemesis Rising", "Effectiveness"],
      ["Desert Mastery", "Effectiveness"],
      ["Cultivate the Sea", "Forest"],
      ["Double or Nothing", "Double"],
      ["Steady Development", "Remnants"],
      ["Calculated Investment", "Quantity"],
    ],
  },
  {
    id: "expedition_easy",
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
      ["The Journey Ahead", "Effectiveness"],
      ["Nemesis Rising", "Monster Modifiers"],
    ],
  },
  {
    id: "temple",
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
      ["History of the Precursors", "Cartography"],
      ["Forest Mastery", "Lineage Gems"],
    ],
  },
  {
    id: "abyss_low",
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
      ["History of the Precursors", "Cartography"],
      ["The Chosen Path", "Rogue Exiles"],
      ...ABYSS_TREE,
    ],
  },
  {
    id: "breach_hiveblood",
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
      ["History of the Precursors", "Cartography"],
      ["Breeding Program", "Ornate"],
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
      ["The Journey Ahead", "Effectiveness"],
      ["Nemesis Rising", "Effectiveness"],
      ["Shape the Chains", "Empower Rares"],
      ["Breeding Program", "Lavish"],
      ["Sole Purpose", "Destruction"],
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
      ["Recurring Nightmares", "Always the Same"],
      ["Nemesis Rising", "Additional Rare Monster"],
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
    atlas: [["Recurring Nightmares", "Always the Same"]],
  },
  {
    id: "tablets",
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
      ["Mountain Mastery", "Tablets"],
      ["The Journey Ahead", "Effectiveness"],
      ["Nemesis Rising", "Effectiveness"],
      ["Cultivate the Sea", "Mountain"],
      ["Steady Development", "Explosives"],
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
    atlas: [["Recurring Nightmares", "Always the Same"]],
  },
  {
    id: "essence",
    waystone: { tier: 1, mods: 3, min: {} },
    tablets: [
      { count: 1, name: "Overseer Tablet", must: [["essence"]] },
      { count: 1, name: "Tablet", must: [["essence"]] },
    ],
    atlas: [
      ["Overlord's Domain", "Essence"],
      ["The Chosen Path", "Essences"],
    ],
  },
];
