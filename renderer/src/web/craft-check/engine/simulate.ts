import {
  BLOODVIALS,
  LORDS,
  bloodforged,
  fitsAfter,
  fracturable,
  removable,
  sideOf,
  type Action,
  type Omens,
  type Outcome,
} from "./actions";
import {
  ARMOURS,
  WEAPONS,
  affixes,
  asItemMod,
  families,
  groupsOf,
  normalPool,
  poolOf,
  rollable,
  slots,
  type AddOptions,
  type Roll,
} from "./engine";
import type {
  Affix,
  Dataset,
  Item,
  ItemMod,
  ModDef,
  Unrevealed,
} from "./types";

/**
 * Trial crafting on a copy of the item. Random results come from the same pool
 * as the percentages; where the game gives no odds (Well of Souls, Bloodmarks,
 * Vaal), every result counts as equally likely.
 */
export type Rand = () => number;

export interface Trial {
  item: Item;
  gone: ItemMod[];
  got: ItemMod[];
}

const pick = <T>(list: T[], rand: Rand): T =>
  list[Math.floor(rand() * list.length)];

function weighted(list: Roll[], rand: Rand): ModDef | null {
  let x = rand() * list.reduce((sum, r) => sum + r.w, 0);
  for (const r of list) if ((x -= r.w) < 0) return r.mod;
  return list[list.length - 1]?.mod ?? null;
}

/** "(80-89)" -> "84(80-89)", the way the game's advanced copy writes it. */
const rollText = (text: string, rand: Rand): string[] =>
  text
    .replace(
      /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g,
      (range, a: string, b: string) => {
        const digits = Math.max(
          ...[a, b].map((s) => (s.split(".")[1] ?? "").length),
        );
        const scale = 10 ** digits;
        const value =
          Math.round((Number(a) + rand() * (Number(b) - Number(a))) * scale) /
          scale;
        return `${value.toFixed(digits)}${range}`;
      },
    )
    .split("\n");

const made = (
  def: ModDef,
  rand: Rand,
  more: Partial<ItemMod> = {},
): ItemMod => ({
  ...asItemMod(def),
  lines: rollText(def.x, rand),
  ...more,
});

const unrevealed = (affix: Affix, source: Unrevealed): ItemMod => ({
  affix,
  name: null,
  lines: [],
  fractured: false,
  desecrated: source.type === "bone",
  crafted: false,
  pending: true,
  source,
  def: null,
});

const without = (item: Item, gone: ItemMod[]): Item => ({
  ...item,
  mods: item.mods.filter((m) => !gone.includes(m)),
});
const withMods = (item: Item, mods: ItemMod[]): Item => ({
  ...item,
  mods: [...item.mods, ...mods],
});
const swap = (item: Item, from: ItemMod, to: ItemMod): Item => ({
  ...item,
  mods: item.mods.map((m) => (m === from ? to : m)),
});

/** Takes `count` random mods out of the list. */
function draw(mods: ItemMod[], count: number, rand: Rand): ItemMod[] {
  const left = [...mods];
  const out: ItemMod[] = [];
  while (out.length < count && left.length) {
    out.push(...left.splice(Math.floor(rand() * left.length), 1));
  }
  return out;
}

function add(
  ds: Dataset,
  item: Item,
  count: number,
  rand: Rand,
  options: AddOptions = {},
): ItemMod[] {
  const got: ItemMod[] = [];
  while (got.length < count) {
    const keep = [...affixes(item), ...got];
    const def = weighted(rollable(ds, item, { ...options, keep }), rand);
    if (!def) break;
    got.push(made(def, rand));
  }
  return got;
}

/** Uses the currency on the item; null if it can't be used. */
export function tryAction(
  ds: Dataset,
  item: Item,
  action: Action,
  omens: Omens,
  rand: Rand,
  chosen: ItemMod | null = null,
): Trial | null {
  const outcome = action.run(item, omens, chosen);
  if (outcome.blocked) return null;
  switch (action.group) {
    case "basic":
      return basicOrb(ds, item, action, omens, outcome, rand);
    case "essence":
    case "alloy":
    case "emotion":
      return guaranteed(ds, item, action, outcome, rand);
    case "abyss":
      return desecrate(item, action, omens, outcome, rand);
    case "mark":
      return mark(item, action, outcome, rand);
    case "rune":
      return {
        item: { ...item, runes: [...item.runes, ds.runes[action.name].line] },
        gone: [],
        got: [],
      };
    case "other":
      return other(ds, item, action, rand);
  }
}

function basicOrb(
  ds: Dataset,
  item: Item,
  action: Action,
  omens: Omens,
  outcome: Outcome,
  rand: Rand,
): Trial {
  const only = sideOf(omens);
  const options = { minLevel: action.min, only };
  const candidates = outcome.removes.map((r) => r.mod);
  const orb = action.name.replace(/^(?:Greater|Perfect) /, "");
  const replace = (
    gone: ItemMod[],
    rarity: Item["rarity"],
    count: number,
    more: AddOptions = options,
  ): Trial => {
    const base = { ...without(item, gone), rarity };
    const got = add(ds, base, count, rand, more);
    return { item: withMods(base, got), gone, got };
  };
  switch (orb) {
    case "Orb of Transmutation":
    case "Orb of Augmentation":
      return replace([], "Magic", 1);
    case "Regal Orb":
      return replace([], "Rare", 1);
    case "Orb of Alchemy": {
      if (!only) return replace(candidates, "Rare", 4);
      const max = slots(item, "Rare", [])[only].max;
      const first = replace(candidates, "Rare", max);
      const rest = add(ds, first.item, 4 - max, rand, {
        only: only === "p" ? "s" : "p",
      });
      return {
        ...first,
        item: withMods(first.item, rest),
        got: [...first.got, ...rest],
      };
    }
    case "Exalted Orb":
      return replace(
        [],
        "Rare",
        omens.has("Omen of Greater Exaltation") ? 2 : 1,
      );
    case "Chaos Orb":
      // The omen picks the side of the removed mod, not of the new one.
      return replace(draw(candidates, 1, rand), "Rare", 1, {
        minLevel: action.min,
      });
    case "Orb of Annulment":
      return replace(
        draw(candidates, omens.has("Omen of Greater Annulment") ? 2 : 1, rand),
        item.rarity,
        0,
      );
    default:
      throw new Error(`no simulation for ${action.name}`);
  }
}

function guaranteed(
  ds: Dataset,
  item: Item,
  action: Action,
  outcome: Outcome,
  rand: Rand,
): Trial {
  const gone = draw(
    outcome.removes.map((r) => r.mod),
    1,
    rand,
  );
  const { crafted, fractured } = ds.guaranteed[action.name];
  const def = pick(fitsAfter(item, gone[0] ?? null, outcome.sure), rand);
  const got = [made(def, rand, { crafted, fractured })];
  return {
    item: withMods({ ...without(item, gone), rarity: "Rare" }, got),
    gone,
    got,
  };
}

function desecrate(
  item: Item,
  action: Action,
  omens: Omens,
  outcome: Outcome,
  rand: Rand,
): Trial {
  const source: Unrevealed = {
    type: "bone",
    min: action.min ?? 0,
    lord: LORDS.find(([, omen]) => omens.has(omen))?.[0] ?? null,
    altered: action.name.startsWith("Altered"),
  };
  const candidates = outcome.removes.map((r) => r.mod);
  if (omens.has("Omen of Putrefaction")) {
    const bare = { ...without(item, candidates), corrupted: true };
    const open = slots(bare);
    const got = (["p", "s"] as const).flatMap((side) =>
      Array.from({ length: open[side].open }, () => unrevealed(side, source)),
    );
    return { item: withMods(bare, got), gone: candidates, got };
  }
  const gone = draw(candidates, 1, rand);
  const left = without(item, gone);
  const open = slots(left);
  const side =
    sideOf(omens) ??
    gone[0]?.affix ??
    pick(
      (["p", "s"] as const).filter((a) => open[a].open),
      rand,
    );
  const got = [unrevealed(side, source)];
  return { item: withMods(left, got), gone, got };
}

function mark(item: Item, action: Action, outcome: Outcome, rand: Rand): Trial {
  const chosen = outcome.removes[0].mod;
  const vial = BLOODVIALS.find(([name]) => name === action.name);
  const next = outcome.sure.length
    ? made(outcome.sure[0], rand)
    : unrevealed(
        chosen.affix!,
        vial
          ? { type: "bloodmark", tag: vial[1] }
          : { type: "forgemark", min: action.min ?? 0 },
      );
  return { item: swap(item, chosen, next), gone: [chosen], got: [next] };
}

/** Reforging Bench: every Forgemark and Bloodmark on the item is revealed. */
export function revealMarks(ds: Dataset, item: Item, rand: Rand): Trial {
  const out: Trial = { item, gone: [], got: [] };
  for (const mod of item.mods) {
    if (!mod.source || mod.source.type === "bone") continue;
    const def =
      mod.source.type === "forgemark"
        ? weighted(
            rollable(ds, out.item, {
              keep: affixes(out.item).filter((m) => m !== mod),
              minLevel: mod.source.min,
              only: mod.affix!,
            }),
            rand,
          )
        : pick(
            fitsAfter(out.item, mod, bloodforged(ds, item, mod.source.tag)),
            rand,
          );
    if (!def) continue;
    const next = made(def, rand, {
      fractured: mod.source.type === "forgemark",
    });
    out.item = swap(out.item, mod, next);
    out.got.push(next);
  }
  return out;
}

/** Well of Souls: the three choices for an unrevealed Desecrated mod. */
export function wellChoices(
  ds: Dataset,
  item: Item,
  mod: ItemMod,
  rand: Rand,
): ModDef[] {
  if (mod.source?.type !== "bone") return [];
  const { min, lord, altered } = mod.source;
  const taken = groupsOf(affixes(item).filter((m) => m !== mod));
  const fits = (m: ModDef) =>
    m.t === mod.affix &&
    m.l <= item.ilvl &&
    m.l >= min &&
    !m.g.some((g) => taken.has(g));
  const pool = poolOf(ds, item);
  const own = [...(altered ? pool.breach : []), ...pool.desecrated]
    .map((i) => ds.mods[i])
    .filter(fits);
  const weights = new Map(
    normalPool(ds, item).map(([i, w]) => [ds.mods[i], w || 1]),
  );
  // Every mod type counts the same; its tier is drawn by weight.
  const normal = families(ds, item, [...weights.keys()].filter(fits)).map((f) =>
    f.tiers.map((t) => ({ mod: t.mod, w: weights.get(t.mod)!, p: 0 })),
  );
  const out: ModDef[] = [];
  const take = (from: ModDef[]) => {
    const used = new Set(out.flatMap((m) => m.g));
    const left = from.filter((m) => !m.g.some((g) => used.has(g)));
    if (left.length) out.push(pick(left, rand));
    return left.length > 0;
  };
  if (lord) take(own.filter((m) => m.n.includes(lord)));
  while (
    out.length < 3 &&
    take([...own, ...normal.map((tiers) => weighted(tiers, rand)!)])
  );
  return out;
}

export function revealDesecrated(
  item: Item,
  mod: ItemMod,
  def: ModDef,
  rand: Rand,
): Trial {
  const next = made(def, rand, { desecrated: true });
  return { item: swap(item, mod, next), gone: [], got: [next] };
}

function other(ds: Dataset, item: Item, action: Action, rand: Rand): Trial {
  if (action.name === "Divine Orb") {
    const mods = item.mods.map((m) =>
      m.def && !m.fractured ? { ...m, lines: rollText(m.def.x, rand) } : m,
    );
    return {
      item: { ...item, mods },
      gone: [],
      got: mods.filter((m) => !item.mods.includes(m)),
    };
  }
  if (action.name === "Fracturing Orb") {
    const hit = pick(fracturable(item), rand);
    const next = { ...hit, fractured: true };
    return { item: swap(item, hit, next), gone: [], got: [next] };
  }
  return vaal(ds, { ...item, corrupted: true }, rand);
}

/** No socket result for caster weapons, jewellery, quivers and jewels. */
const canVaalSocket = (kind: string) =>
  ARMOURS.has(kind) ||
  (WEAPONS.has(kind) && !["Wand", "Staff", "Sceptre"].includes(kind));

function vaal(ds: Dataset, item: Item, rand: Rand): Trial {
  const pool = poolOf(ds, item).corrupted.map((i) => ds.mods[i]);
  const outcomes = [
    "none",
    ...(removable(item).length ? ["mods"] : []),
    ...(pool.length ? ["enchant"] : []),
    ...(canVaalSocket(item.baseDef.k) ? ["socket"] : []),
  ];
  switch (pick(outcomes, rand)) {
    case "mods": {
      const gone = draw(removable(item), 1 + Math.floor(rand() * 3), rand);
      const base = without(item, gone);
      const got = add(ds, base, gone.length, rand);
      return { item: withMods(base, got), gone, got };
    }
    case "enchant": {
      const got = made(pick(pool, rand), rand);
      return {
        item: { ...item, enchants: [...item.enchants, ...got.lines] },
        gone: [],
        got: [got],
      };
    }
    case "socket":
      return {
        item: { ...item, sockets: item.sockets + 1 },
        gone: [],
        got: [],
      };
    default:
      return { item, gone: [], got: [] };
  }
}
