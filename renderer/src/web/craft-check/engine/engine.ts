import type { Affix, Dataset, Item, ItemMod, ModDef, Pool } from "./types";

export interface Slots {
  max: number;
  used: number;
  open: number;
}
export interface Roll {
  mod: ModDef;
  w: number;
  p: number;
}

export const WEAPONS = new Set([
  "Claw",
  "Dagger",
  "Wand",
  "One Hand Sword",
  "One Hand Axe",
  "One Hand Mace",
  "Sceptre",
  "Spear",
  "Flail",
  "Bow",
  "Staff",
  "Two Hand Sword",
  "Two Hand Axe",
  "Two Hand Mace",
  "Warstaff",
  "Crossbow",
  "TrapTool",
  "Talisman",
]);
export const ARMOURS = new Set([
  "Body Armour",
  "Helmet",
  "Gloves",
  "Boots",
  "TowerShield",
  "Targe",
  "Buckler",
  "CrestShield",
  "Focus",
]);

export const poolOf = (ds: Dataset, item: Item): Pool =>
  ds.pools[item.baseDef.p]!;
export const affixes = (item: Item): ItemMod[] =>
  item.mods.filter((m) => m.affix);

/** How many prefixes and suffixes the rarity allows (Rare jewel: 2/2), plus changes like "+1 Suffix Modifier allowed". */
export function maxSlots(
  item: Item,
  rarity = item.rarity,
): Record<Affix, number> {
  const base =
    rarity === "Magic"
      ? 1
      : rarity === "Rare"
        ? item.baseDef.k === "Jewel"
          ? 2
          : 3
        : 0;
  const max = { p: base, s: base };
  if (base)
    for (const l of [...item.mods.flatMap((m) => m.lines), ...item.runes]) {
      const c = /^([+-]\d+) (Prefix|Suffix) Modifiers? allowed/i.exec(l);
      if (c) max[c[2]!.toLowerCase() === "prefix" ? "p" : "s"] += Number(c[1]);
    }
  return { p: Math.max(0, max.p), s: Math.max(0, max.s) };
}

/** A mod that changes how many fit ("+1 Suffix Modifier allowed"): the side and by how many. */
export function extraPlaces(def: ModDef): [side: Affix, by: number] | null {
  const x = /^([+-]\d+) (Prefix|Suffix) Modifiers? allowed/i.exec(def.x);
  return x
    ? [x[2]!.toLowerCase() === "prefix" ? "p" : "s", Number(x[1])]
    : null;
}
export function slots(
  item: Item,
  rarity = item.rarity,
  mods = affixes(item),
): Record<Affix, Slots> {
  const max = maxSlots(item, rarity);
  const one = (a: Affix): Slots => {
    const used = mods.filter((m) => m.affix === a).length;
    return {
      max: Math.max(max[a], used),
      used,
      open: Math.max(0, max[a] - used),
    };
  };
  return { p: one("p"), s: one("s") };
}

/** Mods that socketed "Can roll Berserking modifiers" runes add to the pool (their weights aren't known). */
export function unlocked(ds: Dataset, item: Item): number[] {
  const pool = poolOf(ds, item);
  return item.runes.flatMap(
    (l) =>
      pool.unlock[
        /^Can roll (.+) modifiers$/.exec(l)?.[1]?.toLowerCase() ?? ""
      ] ?? [],
  );
}

/** No source gives mod weights for this item type (jewels): its odds would treat every mod as equally likely. */
export const evenOdds = (ds: Dataset, item: Item): boolean => {
  const { wq, normal } = poolOf(ds, item);
  return normal.length > 0 && wq[0] + wq[1] === 0;
};

/** The normal pool the item can roll right now; mods opened by a rune go last with weight 0 (unknown). */
export const normalPool = (
  ds: Dataset,
  item: Item,
): [mod: number, weight: number][] => [
  ...poolOf(ds, item).normal,
  ...unlocked(ds, item).map((i): [number, number] => [i, 0]),
];

/** The tiers of one stat are a family (group + stat ids + prefix/suffix). */
export const family = (m: ModDef): string =>
  `${m.t}|${m.g.join(",")}|${m.s.join("+")}`;
export const groupsOf = (mods: ItemMod[]): Set<string> =>
  new Set(mods.flatMap((m) => m.def?.g ?? []));

export interface AddOptions {
  /** Mods that stay on the item (for orbs that remove first, like Chaos). */
  keep?: ItemMod[];
  rarity?: Item["rarity"];
  minLevel?: number;
  only?: Affix;
  /** Don't check slots: for the question "can this base ever get it". */
  ignoreSlots?: boolean;
}

/**
 * What one random mod can be, with the odds.
 * Rules: item level, full slots, group clashes, Minimum Modifier Level. Game text: mods below the minimum are
 * left out, but if that would remove a whole mod type, its highest tier stays.
 */
export function rollable(ds: Dataset, item: Item, o: AddOptions = {}): Roll[] {
  const keep = o.keep ?? affixes(item);
  const sl = slots(item, o.rarity ?? item.rarity, keep);
  const taken = groupsOf(keep);
  const pool = normalPool(ds, item);
  const known = pool
    .map((x) => x[1])
    .filter(Boolean)
    .sort((a, b) => a - b);
  const fallback = known[known.length >> 1] ?? 1000;

  let list = pool
    .map(([i, w]) => ({ mod: ds.mods[i]!, w: w || fallback, p: 0 }))
    .filter(
      ({ mod }) =>
        mod.l <= item.ilvl &&
        (!o.only || mod.t === o.only) &&
        (o.ignoreSlots || sl[mod.t!].open > 0) &&
        !mod.g.some((g) => taken.has(g)),
    );

  if (o.minLevel) {
    const top = new Map<string, number>();
    for (const r of list)
      top.set(family(r.mod), Math.max(top.get(family(r.mod)) ?? 0, r.mod.l));
    list = list.filter(
      ({ mod }) => mod.l >= o.minLevel! || mod.l === top.get(family(mod)),
    );
  }
  const total = list.reduce((s, r) => s + r.w, 0);
  for (const r of list) r.p = r.w / total;
  return list;
}

/** An item mod made from its definition, without rolled values. */
export const asItemMod = (def: ModDef): ItemMod => ({
  affix: def.t,
  name: def.n,
  lines: [],
  fractured: false,
  desecrated: false,
  crafted: false,
  pending: false,
  def,
});

/** Repeatable randomness (mulberry32). */
export function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The chance of each mod being on the item after adding `count` mods in a row.
 * Exact for one mod; for more, the odds of each step are averaged over samples.
 */
export function rollMany(
  ds: Dataset,
  item: Item,
  count: number,
  o: AddOptions = {},
): Roll[] {
  if (count <= 1) return rollable(ds, item, o);
  const sum = new Map<ModDef, Roll>();
  const runs = 300;
  const rand = rng(1234567);
  for (let i = 0; i < runs; i++) {
    const keep = [...(o.keep ?? affixes(item))];
    for (let n = 0; n < count; n++) {
      const list = rollable(ds, item, { ...o, keep });
      if (!list.length) break;
      let x = rand();
      let hit = list.at(-1)!;
      for (const r of list) {
        const prev = sum.get(r.mod);
        if (prev) prev.p += r.p / runs;
        else sum.set(r.mod, { ...r, p: r.p / runs });
        if (x >= 0 && (x -= r.p) < 0) hit = r;
      }
      keep.push(asItemMod(hit.mod));
    }
  }
  return [...sum.values()];
}

export interface Tier {
  mod: ModDef;
  tier: number;
  p: number;
  locked: boolean;
}
export interface Family {
  key: string;
  affix: Affix;
  label: string;
  tags: string[];
  p: number;
  tiers: Tier[];
  have: ItemMod | null;
}

/** All mod families the base can roll; tier 1 is the highest. Whether the item can really get one is up to `reachAll`, since that depends on what you use. */
export function families(
  ds: Dataset,
  item: Item,
  defs = normalPool(ds, item).map((x) => ds.mods[x[0]]!),
  rolls: Roll[] = [],
): Family[] {
  const prob = new Map(rolls.map((r) => [r.mod, r.p]));
  const taken = new Map(
    affixes(item).flatMap((m) => (m.def?.g ?? []).map((g) => [g, m] as const)),
  );
  const by = new Map<string, ModDef[]>();
  for (const m of defs)
    (by.get(family(m)) ?? by.set(family(m), []).get(family(m))!).push(m);
  return [...by]
    .map(([key, mods]) => {
      mods.sort((a, b) => b.l - a.l);
      const tiers = mods.map((mod, i) => ({
        mod,
        tier: i + 1,
        p: prob.get(mod) ?? 0,
        locked: mod.l > item.ilvl,
      }));
      const top = mods[0]!;
      const clash = top.g.map((g) => taken.get(g)).find(Boolean) ?? null;
      const have = clash?.def && family(clash.def) === key ? clash : null;
      return {
        key,
        affix: top.t!,
        label: top.x
          .replace(/\(-?[\d.]+--?[\d.]+\)/g, "#")
          .replace(/\n/g, " / "),
        tags: top.tags,
        p: tiers.reduce((s, t) => s + t.p, 0),
        tiers,
        have,
      };
    })
    .sort((a, b) => b.p - a.p || a.label.localeCompare(b.label));
}

/** The chances after removing one of `gone` first, each equally likely. */
export function rollAfterRemoval(
  ds: Dataset,
  item: Item,
  gone: ItemMod[],
  o: AddOptions = {},
): Roll[] {
  const sum = new Map<ModDef, Roll>();
  for (const mod of gone) {
    for (const r of rollable(ds, item, {
      ...o,
      keep: affixes(item).filter((m) => m !== mod),
    })) {
      const prev = sum.get(r.mod);
      if (prev) prev.p += r.p / gone.length;
      else sum.set(r.mod, { ...r, p: r.p / gone.length });
    }
  }
  return [...sum.values()];
}
