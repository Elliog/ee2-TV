import {
  ARMOURS,
  WEAPONS,
  affixes,
  families,
  groupsOf,
  normalPool,
  poolOf,
  rollAfterRemoval,
  rollMany,
  rollable,
  slots,
  type Roll,
} from "./engine";
import type { Affix, Dataset, Item, ItemMod, ModDef } from "./types";

/** Why an action can't be used: a translation key and its parameters. */
export interface Blocked {
  key: string;
  params?: Record<string, number | string>;
}

export interface Outcome {
  /** null: it can be used. */
  blocked: Blocked | null;
  /** Mods that can be added at random. p: the chance to have the mod after one use. */
  adds: Roll[];
  /** Guaranteed mods; if there are several, you get one of them. */
  sure: ModDef[];
  removes: Array<{ mod: ItemMod; p: number }>;
  /** Possible results without known odds. */
  options: ModDef[];
}

export const GROUPS = [
  "basic",
  "essence",
  "alloy",
  "emotion",
  "abyss",
  "mark",
  "rune",
  "other",
] as const;
export type Group = (typeof GROUPS)[number];
export type Omens = ReadonlySet<string>;

export interface Action {
  /** Name of the currency in the game. */
  name: string;
  group: Group;
  omens: string[];
  /** Minimum Modifier Level. */
  min?: number;
  minItemLevel?: number;
  maxItemLevel?: number;
  /** Item kinds it works on. */
  fits: (kind: string) => boolean;
  /** For the ones where the player picks the mod: which mods can be picked. */
  choices?: (item: Item) => ItemMod[];
  run: (item: Item, omens?: Omens, chosen?: ItemMod | null) => Outcome;
}

type Run = Action["run"];

const NO_OMENS: Omens = new Set();
/** The Abyssal lords and the omen that guarantees one of their mods. */
export const LORDS: Array<[name: string, omen: string]> = [
  ["Ulaman", "Omen of the Sovereign"],
  ["Amanamu", "Omen of the Liege"],
  ["Kurgal", "Omen of the Blackblooded"],
];
export const ECHOES = "Omen of Abyssal Echoes";
/** Highest item level the plain Forgemarks and Gnawed bones work on. */
const LOW_LEVEL = 64;

const any = () => true;
const isJewel = (kind: string) => kind === "Jewel";
const isJewellery = (kind: string) => ["Amulet", "Ring", "Belt"].includes(kind);

const ok = (outcome: Partial<Outcome>): Outcome => ({
  blocked: null,
  adds: [],
  sure: [],
  removes: [],
  options: [],
  ...outcome,
});
const no = (key: string, params?: Blocked["params"]): Outcome =>
  ok({ blocked: { key, params } });

export const sideOf = (omens: Omens): Affix | undefined => {
  const names = [...omens];
  if (names.some((o) => o.includes("Sinistral"))) return "p";
  if (names.some((o) => o.includes("Dextral"))) return "s";
};
const bothSides = (verb: string) => [
  `Omen of Sinistral ${verb}`,
  `Omen of Dextral ${verb}`,
];

export const removable = (item: Item, only?: Affix): ItemMod[] =>
  affixes(item).filter((m) => !m.fractured && (!only || m.affix === only));
const evenly = (mods: ItemMod[], count = 1): Outcome["removes"] =>
  mods.map((mod) => ({ mod, p: Math.min(1, count / mods.length) }));
const hasOpen = (item: Item, only?: Affix): boolean => {
  const s = slots(item);
  return only ? s[only].open > 0 : s.p.open + s.s.open > 0;
};
/** The mark an Essence of the Abyss leaves: the next bone replaces it. */
const abyssalMark = (item: Item): ItemMod | undefined =>
  affixes(item).find((m) =>
    m.lines.some((l) => l.includes("Mark of the Abyssal Lord")),
  );

/** The checks every currency shares, then its own rule. */
function action(
  spec: Omit<Action, "omens" | "fits"> &
    Partial<Pick<Action, "omens" | "fits">> & {
      rarity?: Array<Item["rarity"]>;
    },
): Action {
  const { rarity, ...rest } = spec;
  const { minItemLevel = 0, maxItemLevel = 100 } = spec;
  return {
    omens: [],
    fits: any,
    ...rest,
    run: (item, omens = NO_OMENS, chosen) => {
      if (item.corrupted) return no("corrupted");
      if (item.sanctified) return no("sanctified");
      if (item.mirrored) return no("mirrored");
      if (item.unidentified) return no("unidentified");
      if (rarity && !rarity.includes(item.rarity)) {
        return no("rarity", { rarity: rarity.join(" / ") });
      }
      if (item.ilvl < minItemLevel) return no("ilvl_min", { n: minItemLevel });
      if (item.ilvl > maxItemLevel) return no("ilvl_max", { n: maxItemLevel });
      return spec.run(item, omens, chosen);
    },
  };
}

/** The plain, Greater and Perfect versions of an orb. */
const tiered = (
  orb: string,
  [greater, perfect]: [number, number],
  rarity: Item["rarity"],
  omens: string[],
  make: (minLevel: number) => Run,
): Action[] =>
  [
    { name: orb, min: 0 },
    { name: `Greater ${orb}`, min: greater },
    { name: `Perfect ${orb}`, min: perfect },
  ].map(({ name, min }) =>
    action({
      name,
      min,
      omens,
      group: "basic",
      rarity: [rarity],
      minItemLevel: min,
      run: make(min),
    }),
  );

function basicOrbs(ds: Dataset): Action[] {
  return [
    ...tiered(
      "Orb of Transmutation",
      [44, 70],
      "Normal",
      [],
      (minLevel) => (item) =>
        ok({ adds: rollable(ds, item, { rarity: "Magic", minLevel }) }),
    ),
    ...tiered(
      "Orb of Augmentation",
      [44, 70],
      "Magic",
      [],
      (minLevel) => (item) =>
        hasOpen(item)
          ? ok({ adds: rollable(ds, item, { minLevel }) })
          : no("full"),
    ),
    ...tiered(
      "Regal Orb",
      [35, 50],
      "Magic",
      bothSides("Coronation"),
      (minLevel) =>
        (item, omens = NO_OMENS) =>
          ok({
            adds: rollable(ds, item, {
              rarity: "Rare",
              minLevel,
              only: sideOf(omens),
            }),
          }),
    ),
    action({
      name: "Orb of Alchemy",
      group: "basic",
      rarity: ["Normal", "Magic"],
      omens: bothSides("Alchemy"),
      run: (item, omens = NO_OMENS) => {
        const side = sideOf(omens);
        const base = { rarity: "Rare" as const, keep: [] };
        const max = side ? slots(item, "Rare", [])[side].max : 0;
        return ok({
          adds: side
            ? [
                ...rollMany(ds, item, max, { ...base, only: side }),
                ...rollMany(ds, item, 4 - max, {
                  ...base,
                  only: side === "p" ? "s" : "p",
                }),
              ]
            : rollMany(ds, item, 4, base),
          removes: evenly(affixes(item), Infinity),
        });
      },
    }),
    ...tiered(
      "Exalted Orb",
      [35, 50],
      "Rare",
      [...bothSides("Exaltation"), "Omen of Greater Exaltation"],
      (minLevel) =>
        (item, omens = NO_OMENS) => {
          const only = sideOf(omens);
          if (!hasOpen(item, only)) return no("full");
          const count = omens.has("Omen of Greater Exaltation") ? 2 : 1;
          return ok({ adds: rollMany(ds, item, count, { minLevel, only }) });
        },
    ),
    ...tiered(
      "Chaos Orb",
      [35, 50],
      "Rare",
      ["Omen of Whittling", ...bothSides("Erasure")],
      (minLevel) =>
        (item, omens = NO_OMENS) => {
          let gone = removable(item, sideOf(omens));
          if (!gone.length) return no("nothing_removable");
          if (omens.has("Omen of Whittling")) {
            const level = (m: ItemMod) => m.def?.l ?? Infinity;
            const lowest = Math.min(...gone.map(level));
            gone = gone.filter((m) => level(m) === lowest);
          }
          return ok({
            removes: evenly(gone),
            adds: rollAfterRemoval(ds, item, gone, { minLevel }),
          });
        },
    ),
    action({
      name: "Orb of Annulment",
      group: "basic",
      rarity: ["Magic", "Rare"],
      omens: [
        ...bothSides("Annulment"),
        "Omen of Greater Annulment",
        "Omen of Light",
      ],
      run: (item, omens = NO_OMENS) => {
        const gone = removable(item, sideOf(omens)).filter(
          (m) => m.desecrated || !omens.has("Omen of Light"),
        );
        if (!gone.length) return no("nothing_removable");
        return ok({
          removes: evenly(gone, omens.has("Omen of Greater Annulment") ? 2 : 1),
        });
      },
    }),
  ];
}

/** Essences, alloys and liquid emotions: the mod depends on the base. */
function guaranteed(ds: Dataset): Action[] {
  const kindsOf = new Map<string, Set<string>>();
  for (const base of Object.values(ds.bases)) {
    for (const [name] of ds.pools[base.p].guaranteed) {
      const kinds = kindsOf.get(name) ?? new Set();
      kindsOf.set(name, kinds.add(base.k));
    }
  }
  return Object.entries(ds.guaranteed).map(([name, info]) => {
    const group = name.endsWith("Alloy")
      ? "alloy"
      : name.includes("Liquid")
        ? "emotion"
        : "essence";
    return action({
      name,
      group,
      fits: (kind) => !!kindsOf.get(name)?.has(kind),
      rarity: [info.upgradesMagic ? "Magic" : "Rare"],
      omens:
        info.upgradesMagic || group === "emotion"
          ? []
          : bothSides("Crystallisation"),
      run: (item, omens = NO_OMENS) => {
        const all = poolOf(ds, item)
          .guaranteed.filter(([currency]) => currency === name)
          .map(([, mod]) => ds.mods[mod]);
        const sure = all.filter((m) => m.l <= item.ilvl);
        // The game text doesn't say what happens below the level of the mod.
        if (!sure.length)
          return no("mod_level", { n: Math.min(...all.map((m) => m.l)) });
        if (info.upgradesMagic) {
          const taken = groupsOf(affixes(item));
          const fit = sure.filter((m) => !m.g.some((g) => taken.has(g)));
          return fit.length ? ok({ sure: fit }) : no("same_group");
        }
        const crafted = affixes(item).filter((m) => m.crafted).length;
        if (info.crafted && crafted >= maxCrafted(item))
          return no("crafted_limit");
        // The removed mod has to make room for the new one.
        const gone = removable(item, sideOf(omens)).filter(
          (mod) => fitsAfter(item, mod, sure).length > 0,
        );
        return gone.length
          ? ok({ sure, removes: evenly(gone) })
          : no("no_room");
      },
    });
  });
}

const maxCrafted = (item: Item): number =>
  1 +
  item.runes.filter((l) => l === "Can have 1 additional Crafted Modifier")
    .length;

/** Which of these mods the item can take once `gone` is off. */
export function fitsAfter(
  item: Item,
  gone: ItemMod | null,
  mods: ModDef[],
): ModDef[] {
  const left = { ...item, mods: item.mods.filter((m) => m !== gone) };
  const open = slots(left, "Rare");
  const taken = groupsOf(affixes(left));
  return mods.filter(
    (m) => m.t && open[m.t].open > 0 && !m.g.some((g) => taken.has(g)),
  );
}

function desecration(ds: Dataset): Action[] {
  const bones: Array<
    [bone: string, qualities: string[], fits: Action["fits"]]
  > = [
    [
      "Jawbone",
      ["Gnawed", "Preserved", "Ancient"],
      (k) => WEAPONS.has(k) || k === "Quiver",
    ],
    ["Rib", ["Gnawed", "Preserved", "Ancient"], (k) => ARMOURS.has(k)],
    ["Collarbone", ["Gnawed", "Preserved", "Ancient", "Altered"], isJewellery],
    ["Cranium", ["Preserved"], isJewel],
  ];
  return bones.flatMap(([bone, qualities, fits]) =>
    qualities.map((quality) => {
      const min = quality === "Ancient" ? 40 : 0;
      return action({
        name: `${quality} ${bone}`,
        group: "abyss",
        min,
        fits,
        rarity: ["Rare"],
        minItemLevel: min,
        maxItemLevel: quality === "Gnawed" ? LOW_LEVEL : undefined,
        omens: [
          ...bothSides("Necromancy"),
          ...(bone === "Jawbone" || bone === "Collarbone"
            ? LORDS.map(([, omen]) => omen)
            : []),
          "Omen of Putrefaction",
        ],
        run: (item, omens = NO_OMENS) => {
          if (item.mods.some((m) => m.desecrated))
            return no("already_desecrated");
          const side = sideOf(omens);
          const pool = poolOf(ds, item);
          const lord = LORDS.find(([, omen]) => omens.has(omen))?.[0];
          const taken = groupsOf(affixes(item));
          const options = [
            ...(quality === "Altered" ? pool.breach : []),
            ...pool.desecrated,
          ]
            .map((i) => ds.mods[i])
            .filter(
              (m) =>
                m.l <= item.ilvl &&
                m.l >= min &&
                (!side || m.t === side) &&
                (!lord || m.n.includes(lord)) &&
                !m.g.some((g) => taken.has(g)),
            );
          if (omens.has("Omen of Putrefaction")) {
            return ok({ options, removes: evenly(removable(item), Infinity) });
          }
          const mark = abyssalMark(item);
          if (mark) {
            const blocked = side && side !== mark.affix && !hasOpen(item, side);
            return blocked
              ? no("full")
              : ok({ options, removes: evenly([mark]) });
          }
          if (hasOpen(item, side)) return ok({ options });
          const gone = removable(item, side);
          return gone.length
            ? ok({ options, removes: evenly(gone) })
            : no("nothing_removable");
        },
      });
    }),
  );
}

type MarkRow = [
  fits: Action["fits"],
  plain: string,
  greater?: string,
  perfect?: string,
];
const FORGEMARKS: MarkRow[] = [
  [
    (k) => WEAPONS.has(k) || k === "Quiver",
    "Crimson Iron",
    "Sanguine Iron",
    "Sovereign Iron",
  ],
  [
    (k) => ARMOURS.has(k) || k === "Belt",
    "Scarlet Hide",
    "Incurable Hide",
    "Undying Hide",
  ],
  [
    (k) => k === "Amulet" || k === "Ring",
    "Vermilion Gold",
    "Auric Gold",
    "Eternal Gold",
  ],
  [isJewel, "Raw Bloodstone"],
];
/** Raises a mod by one tier. */
const UPGRADES: MarkRow[] = [
  [(k) => WEAPONS.has(k) || k === "Quiver", "Sanguar Resin"],
  [(k) => ARMOURS.has(k) || k === "Belt", "Sanguar Thread"],
  [(k) => k === "Amulet" || k === "Ring", "Sanguar Oil"],
];
/** The tag tells which Bloodforged mods each Bloodvial can give. */
export const BLOODVIALS: Array<
  [name: string, tag: string, fits: Action["fits"]]
> = [
  ["Bloodvial of Komaki", "conquerors_karui_mod", (k) => WEAPONS.has(k)],
  ["Bloodvial of Eldra", "conquerors_ezomyte_mod", (k) => ARMOURS.has(k)],
  [
    "Bloodvial of Rithva",
    "conquerors_maraketh_mod",
    (k) => k === "Amulet" || k === "Ring",
  ],
  [
    "Bloodvial of Sevira",
    "conquerors_vampire_mod",
    (k) => k === "Amulet" || k === "Belt",
  ],
];

/**
 * Forgemarks and Bloodmarks take the place of a mod the player picks. An item
 * can hold several until they are revealed, never next to a Fractured mod.
 */
function marks(ds: Dataset): Action[] {
  const replaceable = (item: Item) =>
    affixes(item).filter((m) => !m.pending && !m.fractured);
  const mark = (
    spec: Pick<Action, "name" | "fits" | "min" | "maxItemLevel">,
    choices: (item: Item) => ItemMod[],
    result: (item: Item, chosen: ItemMod) => Outcome,
  ): Action =>
    action({
      ...spec,
      group: "mark",
      choices,
      run: (item, _omens, chosen) => {
        if (item.mods.some((m) => m.fractured)) return no("has_fractured");
        const mods = choices(item);
        if (!mods.length) return no("nothing_to_replace");
        if (!chosen || !mods.includes(chosen)) return no("pick_mod");
        return { ...result(item, chosen), removes: evenly([chosen]) };
      },
    });
  // The revealed mod stays on the side of the one it replaced.
  const forge = (
    name: string,
    fits: Action["fits"],
    min: number,
    maxItemLevel?: number,
  ) =>
    mark({ name, fits, min, maxItemLevel }, replaceable, (item, chosen) =>
      ok({
        adds: rollAfterRemoval(ds, item, [chosen], {
          minLevel: min,
          only: chosen.affix!,
        }),
      }),
    );
  return [
    ...FORGEMARKS.flatMap(([fits, plain, greater, perfect]) => [
      forge(plain, fits, 0, greater ? LOW_LEVEL : undefined),
      ...(greater ? [forge(greater, fits, 35)] : []),
      ...(perfect ? [forge(perfect, fits, 50)] : []),
    ]),
    ...BLOODVIALS.map(([name, tag, fits]) =>
      mark(
        { name, fits },
        (item) =>
          hasBloodmark(ds, item)
            ? []
            : replaceable(item).filter((m) => m.affix === "s"),
        (item, chosen) => {
          const options = fitsAfter(item, chosen, bloodforged(ds, item, tag));
          return options.length ? ok({ options }) : no("no_result");
        },
      ),
    ),
    ...UPGRADES.map(([fits, name]) =>
      mark(
        { name, fits, maxItemLevel: 35 },
        (item) => replaceable(item).filter((m) => nextTier(ds, item, m)),
        (item, chosen) => ok({ sure: [nextTier(ds, item, chosen)!] }),
      ),
    ),
  ];
}

export const bloodforged = (
  ds: Dataset,
  item: Item,
  tag: string | null,
): ModDef[] =>
  poolOf(ds, item)
    .bloodmark.map((i) => ds.mods[i])
    .filter((m) => m.l <= item.ilvl && (!tag || m.tags.includes(tag)));

const hasBloodmark = (ds: Dataset, item: Item): boolean =>
  item.mods.some(
    (m) =>
      m.source?.type === "bloodmark" ||
      (m.def && poolOf(ds, item).bloodmark.some((i) => ds.mods[i] === m.def)),
  );

function nextTier(ds: Dataset, item: Item, mod: ItemMod): ModDef | undefined {
  for (const { tiers } of families(ds, item)) {
    const at = tiers.findIndex((t) => t.mod === mod.def);
    if (at >= 0) return tiers[at - 1]?.mod;
  }
}

/** Runes add their line to the item; the other runes don't change its mods. */
function runes(ds: Dataset): Action[] {
  return Object.entries(ds.runes).map(([name, { line, kinds }]) =>
    action({
      name,
      group: "rune",
      fits: (kind) => kinds.includes(kind),
      run: (item) => (item.runes.includes(line) ? no("rune_present") : ok({})),
    }),
  );
}

function others(ds: Dataset): Action[] {
  return [
    action({
      name: "Divine Orb",
      group: "other",
      run: (item) =>
        item.mods.some((m) => m.def && !m.fractured)
          ? ok({})
          : no("nothing_to_replace"),
    }),
    action({
      name: "Fracturing Orb",
      group: "other",
      rarity: ["Rare"],
      run: (item) => {
        if (item.mods.some((m) => m.fractured)) return no("has_fractured");
        return fracturable(item).length < 4 ? no("needs_four") : ok({});
      },
    }),
    action({
      name: "Vaal Orb",
      group: "other",
      run: (item) =>
        ok({ options: poolOf(ds, item).corrupted.map((i) => ds.mods[i]) }),
    }),
  ];
}

export const fracturable = (item: Item): ItemMod[] =>
  affixes(item).filter((m) => !m.desecrated && !m.pending);

export const buildActions = (ds: Dataset): Action[] => [
  ...basicOrbs(ds),
  ...guaranteed(ds),
  ...desecration(ds),
  ...marks(ds),
  ...runes(ds),
  ...others(ds),
];

export interface Source {
  /** Whether the usual orbs can roll it. */
  orbs: boolean;
  /** The other currencies that give it. */
  from: string[];
  /** Whether the planner can aim for it. */
  plannable: boolean;
}

/** The rune that lets the item roll the mods of a theme. */
const runeFor = (ds: Dataset, theme: string): string[] =>
  Object.keys(ds.runes).filter(
    (name) =>
      ds.runes[name].line.toLowerCase() === `can roll ${theme} modifiers`,
  );

/** Every mod the base can get, whatever the currency. */
export function allSources(ds: Dataset, item: Item): Map<ModDef, Source> {
  const pool = poolOf(ds, item);
  const kind = item.baseDef.k;
  const out = new Map<ModDef, Source>();
  const add = (mod: number, from: string[], plannable = true) => {
    const known = out.get(ds.mods[mod]);
    if (known) known.from.push(...from);
    else out.set(ds.mods[mod], { orbs: !from.length, from, plannable });
  };
  for (const [mod] of normalPool(ds, item)) add(mod, []);
  for (const [name, mod] of pool.guaranteed) add(mod, [name]);
  const bone = desecration(ds).find(
    (a) => a.name.startsWith("Preserved") && a.fits(kind),
  );
  if (bone)
    for (const mod of pool.desecrated) {
      const lord = LORDS.find(([name]) => ds.mods[mod].n.includes(name));
      const omen = lord && bone.omens.includes(lord[1]) ? [lord[1]] : [];
      add(mod, [bone.name, ...omen]);
    }
  for (const mod of pool.breach) add(mod, ["Altered Collarbone"]);
  for (const [name, tag, fits] of BLOODVIALS)
    if (fits(kind))
      for (const mod of pool.bloodmark)
        if (ds.mods[mod].tags.includes(tag)) add(mod, [name]);
  for (const [theme, mods] of Object.entries(pool.unlock))
    for (const mod of mods) add(mod, runeFor(ds, theme));
  for (const mod of pool.corrupted) add(mod, ["Vaal Orb"], false);
  return out;
}
