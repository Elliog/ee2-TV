import {
  affixes,
  asItemMod,
  extraPlaces,
  families,
  family,
  maxSlots,
  normalPool,
  poolOf,
  rollable,
} from "./engine";
import {
  BLOODVIALS,
  LORDS,
  allSources,
  bloodforged,
  type Action,
} from "./actions";
import type { Affix, Dataset, Item, ItemMod, ModDef } from "./types";

/**
 * Craft plan with several steps: the order that gets the wanted mods at the lowest average cost.
 *
 * For the target, the item is reduced to a few numbers (rarity, which targets are there, how many useless prefixes/suffixes, and what is
 * desecrated, crafted or fractured). In every state the possible results of every item come from the mod pool, then the item with the
 * lowest "average cost to finish from here" is picked (stochastic shortest path).
 * The result is an average: a single try can end up much cheaper or much more expensive.
 */
interface Use {
  action: Action;
  omens: string[];
  /** How many to use before revealing: Forgemarks go on together. */
  times: number;
}
export interface Stage {
  /** null: drop the item, get a new white base. */
  use: { name: string; omens: string[]; times: number } | null;
  /** Chance to get to the next step with one use; 1: certain. */
  hit: number;
  /** Targets expected to be on the item after this use. */
  have: ModDef[];
}
export interface Route {
  /** To socket before anything else; their price is part of the cost. */
  runes: string[];
  /** Average cost to finish, in Exalted. */ cost: number;
  stages: Stage[];
}
export type PriceOf = (name: string) => number | null;

interface State {
  r: 0 | 1 | 2;
  had: number;
  blk: number;
  j: [number, number];
  /** 0 none, 1 a target, 2 a useless prefix, 3 a useless suffix. */ des: number;
  crafted: boolean;
  /** What is Fractured: 0 nothing, i + 1 the target i, LOCKED_JUNK + side a useless mod. */
  f: number;
  /** The rune for one more suffix is in. */
  rune: boolean;
}
type Dist = [p: number, s: State][];
interface Info {
  w: [number, number];
  t: number[];
  g: number[];
}
const SIDES: Affix[] = ["p", "s"];
const ix = (a: Affix) => (a === "p" ? 0 : 1);
const bits = (n: number) => {
  let c = 0;
  for (; n; n &= n - 1) c++;
  return c;
};
export const fits = (def: ModDef | null, t: ModDef) =>
  !!def && family(def) === family(t) && def.l >= t.l;
const DEAD = -1;
/** The most the state of the planner has room for. */
export const MAX_TARGETS = 7;
const LOCKED_JUNK = MAX_TARGETS + 1;
/** What each click and each new base is worth as effort, in Exalted: so it doesn't suggest a thousand tries to save a few Exalted. Not part of the cost that is shown. */
const EFFORT = 0.5;
const FETCH = 1.5;

/** Forgemarks put on together: [prefixes, suffixes]. */
const FORGE_COUNTS = [
  [1, 0],
  [0, 1],
  [2, 0],
  [1, 1],
  [0, 2],
  [3, 0],
  [2, 1],
  [1, 2],
  [0, 3],
] as const;

/** All state changes for one kind of item and one set of targets. */
class Model {
  k: number;
  cap: [number, number];
  side: number[];
  fixed: ItemMod[];
  desOnly: boolean[];
  maxCrafted: number;
  /** Targets that change how many mods fit ("+1 Suffix Modifier allowed"): the side and by how many. */
  private readonly extra: ([side: number, by: number] | null)[];
  readonly uses: {
    use: Use;
    cost: number;
    run: (s: State, real: ItemMod[] | null) => Dist | null;
  }[] = [];

  private infos = new Map<string, Info>();
  ds: Dataset;
  item: Item;
  targets: ModDef[];
  /** Targets that the desecrated mod on the item blocks. */
  private desBlk = 0;
  /** Side of the mods that can block a target. The other one for targets with a twin there (the Mark of the Abyssal Lord can be a prefix or a suffix). */
  private readonly from: number[];
  /** Targets whose twin is Crafted: with the twin, the Crafted mod goes too. */
  private readonly craftedTwin: boolean[];
  constructor(
    ds: Dataset,
    item: Item,
    targets: ModDef[],
    actions: Action[],
    price: PriceOf,
    /** Rune for one more suffix, to socket once the others are full. */
    private readonly suffixRune: string | null,
  ) {
    this.ds = ds;
    this.item = item;
    this.targets = targets;
    this.k = targets.length;
    this.side = targets.map((t) => ix(t.t!));
    this.fixed = affixes(item).filter(
      (m) => m.fractured && !targets.some((t) => fits(m.def, t)),
    );
    const max = maxSlots(item, "Rare");
    this.cap = [
      max.p - this.fixed.filter((m) => m.affix === "p").length,
      max.s - this.fixed.filter((m) => m.affix === "s").length,
    ];
    this.extra = targets.map((t) => {
      const x = extraPlaces(t);
      return x && [ix(x[0]), x[1]];
    });
    for (const [i, x] of this.extra.entries())
      if (x && affixes(item).some((m) => fits(m.def, targets[i]!)))
        this.cap[x[0]]! -= x[1];
    this.maxCrafted =
      1 +
      item.runes.filter((l) => l === "Can have 1 additional Crafted Modifier")
        .length;
    const pool = poolOf(ds, item);
    const easy = new Set(
      [
        ...normalPool(ds, item).map(([i]) => i),
        ...pool.guaranteed.map(([, i]) => i),
        ...pool.bloodmark,
      ].map((i) => ds.mods[i]!),
    );
    this.desOnly = targets.map((t) => ![...easy].some((m) => fits(m, t)));
    const twins = targets.map((t) =>
      pool.guaranteed
        .filter(
          ([, i]) =>
            ds.mods[i]!.t !== t.t && ds.mods[i]!.g.some((g) => t.g.includes(g)),
        )
        .map(([n]) => n),
    );
    this.from = targets.map((t, i) =>
      twins[i]!.length ? 1 - ix(t.t!) : ix(t.t!),
    );
    this.craftedTwin = twins.map((l) =>
      l.some((n) => ds.guaranteed[n]?.crafted),
    );
    this.build(actions, price);
  }

  done(s: State): boolean {
    return s.had === (1 << this.k) - 1;
  }

  capOf(s: State, a: number): number {
    return s.r === 2
      ? this.extra.reduce(
          (c, x, i) => (x && x[0] === a && (s.had >> i) & 1 ? c + x[1] : c),
          this.cap[a]! + Number(s.rune && a === 1),
        )
      : s.r === 1
        ? Math.min(1, this.cap[a]!)
        : 0;
  }

  hadOn(s: State, a: number): number {
    let c = 0;
    for (let i = 0; i < this.k; i++)
      if ((s.had >> i) & 1 && this.side[i] === a) c++;
    return c;
  }

  open(s: State, a: number): boolean {
    return this.hadOn(s, a) + s.j[a]! < this.capOf(s, a);
  }

  /** Weights of the pool: totals per side, the targets (t) and the lower tiers that block them (g). */
  info(min: number, had: number): Info {
    const key = `${min}|${had}`;
    const old = this.infos.get(key);
    if (old) return old;
    const keep = [
      ...this.fixed,
      ...this.targets.filter((_, i) => (had >> i) & 1).map(asItemMod),
    ];
    const out: Info = {
      w: [0, 0],
      t: this.targets.map(() => 0),
      g: this.targets.map(() => 0),
    };
    for (const r of rollable(this.ds, this.item, {
      keep,
      rarity: "Rare",
      ignoreSlots: true,
      ...(min ? { minLevel: min } : {}),
    })) {
      out.w[ix(r.mod.t!)]! += r.w;
      this.targets.forEach((t, i) => {
        if ((had >> i) & 1) return;
        if (fits(r.mod, t)) out.t[i]! += r.w;
        else if (r.mod.g.some((g) => t.g.includes(g))) out.g[i]! += r.w;
      });
    }
    this.infos.set(key, out);
    return out;
  }

  add(dist: Dist, min: number, only?: Affix): Dist {
    const out: Dist = [];
    for (const [p, s] of dist) {
      const info = this.info(min, s.had);
      const w: [number, number] = [0, 0];
      const gain: [number, number][] = [];
      for (const a of [0, 1]) {
        if ((only && ix(only) !== a) || !this.open(s, a)) continue;
        let side = info.w[a]!;
        let junk = side;
        for (let i = 0; i < this.k; i++)
          if (this.side[i] === a && !((s.had >> i) & 1)) {
            junk -= info.t[i]!;
            if ((s.blk >> i) & 1) side -= info.t[i]! + info.g[i]!;
          }
        for (let i = 0; i < this.k; i++)
          if (
            this.side[i] === a &&
            !((s.had >> i) & 1) &&
            !((s.blk >> i) & 1) &&
            info.t[i]
          ) {
            const loose = s.j[a]! - this.blockers(s, a);
            const x =
              info.t[i]! * (junk > 0 ? (1 - info.g[i]! / junk) ** loose : 1);
            gain.push([i, x]);
          }
        w[a] = Math.max(0, side);
      }
      const total = w[0] + w[1];
      if (total <= 0) {
        out.push([p, s]);
        continue;
      }
      const hit: [number, number] = [0, 0];
      for (const [i, x] of gain) {
        hit[this.side[i]! as 0 | 1] += x;
        out.push([(p * x) / total, { ...s, had: s.had | (1 << i) }]);
      }
      for (const a of [0, 1] as const) {
        const x = w[a] - hit[a];
        if (x > 1e-9) out.push([(p * x) / total, this.junk(s, a, 1)]);
      }
    }
    return out;
  }

  blockers(s: State, a: number): number {
    let c = 0;
    for (let i = 0; i < this.k; i++)
      if ((s.blk >> i) & 1 && this.from[i] === a) c++;
    return c;
  }

  /** Useless mods that can still be removed. */
  loose(s: State, a: number): number {
    return s.j[a]! - Number(s.f === LOCKED_JUNK + a);
  }

  junk(s: State, a: number, d: number): State {
    const j: [number, number] = [s.j[0], s.j[1]];
    j[a]! += d;
    return { ...s, j };
  }

  lose(s: State, i: number, p: number): Dist {
    const had = s.had & ~(1 << i);
    const next = { ...s, had };
    const left = this.targets.some((_, n) => (had >> n) & 1 && this.desOnly[n]);
    if (this.desOnly[i])
      return [[p, { ...next, des: s.des === 1 ? 0 : s.des }]];
    const n = bits(s.had);
    // Which target came as desecrated or crafted isn't tracked; every removed one counts as equally likely to be it.
    const free = (s.des === 1 && !left) || s.crafted;
    return !free
      ? [[p, next]]
      : n === 1
        ? [[p, { ...next, des: s.des === 1 ? 0 : s.des, crafted: false }]]
        : [
            [
              p / n,
              {
                ...next,
                des: s.des === 1 && !left ? 0 : s.des,
                crafted: false,
              },
            ],
            [(p * (n - 1)) / n, next],
          ];
  }

  dropJunk(s: State, a: number, p: number): Dist {
    const n = this.loose(s, a);
    const out: Dist = [];
    if (!n) return out;
    const base = this.junk(s, a, -1);
    const marked = s.des === 2 + a ? 1 : 0;
    const own = marked ? this.desBlk : 0;
    const blocked: number[] = [];
    for (let i = 0; i < this.k; i++)
      if (((s.blk & ~own) >> i) & 1 && this.from[i] === a) blocked.push(i);
    let rest = n;
    if (marked) {
      out.push([p / n, this.unmark(base)]);
      rest--;
    }
    for (const i of blocked)
      if (rest > 0) {
        out.push([
          p / n,
          {
            ...base,
            blk: s.blk & ~(1 << i),
            crafted: s.crafted && !this.craftedTwin[i],
          },
        ]);
        rest--;
      }
    if (rest > 0) out.push([(p * rest) / n, base]);
    return out;
  }

  /** The useless desecrated mod is gone. */
  unmark(s: State): State {
    return { ...s, des: 0, blk: s.blk & ~this.desBlk };
  }

  /** Results of removing a mod. On the real item, which mods can be removed comes from the rule of the currency itself. */
  drop(s: State, real: ItemMod[] | null, only?: Affix): Dist {
    if (real)
      return real.flatMap((m): Dist => this.without(s, m, 1 / real.length));
    const out: Dist = [];
    let n = 0;
    const t: number[] = [];
    for (let i = 0; i < this.k; i++)
      if (
        (s.had >> i) & 1 &&
        s.f !== i + 1 &&
        (!only || this.side[i] === ix(only))
      ) {
        t.push(i);
        n++;
      }
    const j = [0, 1].map((a) =>
      !only || ix(only) === a ? this.loose(s, a) : 0,
    );
    n += j[0]! + j[1]!;
    if (!n) return out;
    for (const i of t) out.push(...this.lose(s, i, 1 / n));
    for (const a of [0, 1]) out.push(...this.dropJunk(s, a, j[a]! / n));
    return out;
  }

  without(s: State, m: ItemMod, p: number): Dist {
    const i = this.targets.findIndex((t) => fits(m.def, t));
    if (i >= 0)
      return [
        [
          p,
          {
            ...s,
            had: s.had & ~(1 << i),
            des: m.desecrated ? 0 : s.des,
            crafted: m.crafted ? false : s.crafted,
          },
        ],
      ];
    const a = ix(m.affix!);
    const next = this.junk(s, a, -1);
    let blk = s.blk;
    this.targets.forEach((t, n) => {
      if (m.def?.g.some((g) => t.g.includes(g))) blk &= ~(1 << n);
    });
    return [
      [
        p,
        {
          ...next,
          blk,
          des: m.desecrated ? 0 : s.des,
          crafted: m.crafted ? false : s.crafted,
        },
      ],
    ];
  }

  /** Omen of Whittling: the mod with the lowest required level is removed. */
  whittle(s: State, real: ItemMod[] | null): Dist {
    if (real) return this.drop(s, real);
    const t = this.targets
      .map((m, i) => [i, m.l] as const)
      .filter(([i]) => (s.had >> i) & 1 && s.f !== i + 1);
    const j = [this.loose(s, 0), this.loose(s, 1)] as const;
    const n = j[0] + j[1];
    if (!t.length) return this.drop(s, null);
    const low = t.reduce((a, b) => (b[1] < a[1] ? b : a));
    if (!n) return this.lose(s, low[0], 1);
    const p = 1 - (1 - this.below(low[1])) ** n;
    return [
      ...(p > 0
        ? [
            ...this.dropJunk(s, 0, (p * j[0]) / n),
            ...this.dropJunk(s, 1, (p * j[1]) / n),
          ]
        : []),
      ...(p < 1 ? this.lose(s, low[0], 1 - p) : []),
    ];
  }

  private levels: [number, number][] | null = null;
  /** Share of random mods that are below this level (counted as if they came from orbs with a minimum level of 50). */
  below(level: number): number {
    this.levels ??= rollable(this.ds, this.item, {
      keep: this.fixed,
      rarity: "Rare",
      ignoreSlots: true,
      minLevel: 50,
    }).map((r) => [r.mod.l, r.p]);
    return this.levels.reduce((sum, [l, p]) => sum + (l < level ? p : 0), 0);
  }

  /** Chance that a target is one of the three options in the Well of Souls; every kind counts the same (the game doesn't say). */
  private wells = new Map<string, number[]>();
  well(
    bone: {
      min: number;
      altered: boolean;
      lord: string | null;
      echoes: boolean;
    },
    had: number,
    a: number,
  ): number[] {
    const key = `${bone.min}|${bone.altered}|${bone.lord}|${had}|${a}`;
    let one = this.wells.get(key);
    if (!one) {
      const { ds, item } = this;
      const pool = poolOf(ds, item);
      const taken = new Set([
        ...this.fixed.flatMap((m) => m.def?.g ?? []),
        ...this.targets.filter((_, i) => (had >> i) & 1).flatMap((t) => t.g),
      ]);
      const can = (m: ModDef) =>
        ix(m.t!) === a &&
        m.l <= item.ilvl &&
        m.l >= bone.min &&
        !m.g.some((g) => taken.has(g));
      const own = [...(bone.altered ? pool.breach : []), ...pool.desecrated]
        .map((i) => ds.mods[i]!)
        .filter(can);
      const weight = new Map(
        normalPool(ds, item).map(([i, w]) => [ds.mods[i]!, w || 1] as const),
      );
      const fams = families(ds, item, [...weight.keys()].filter(can));
      const n = own.length + fams.length;
      const lords = bone.lord
        ? own.filter((m) => m.n.includes(bone.lord!))
        : [];
      one = this.targets.map((t, i) => {
        if (this.side[i] !== a || (had >> i) & 1 || !n) return 0;
        const mine = own.filter((m) => fits(m, t));
        const picks = bone.lord ? 2 : 3;
        const first = lords.length
          ? mine.filter((m) => lords.includes(m)).length / lords.length
          : 0;
        if (mine.length)
          return 1 - (1 - first) * (1 - Math.min(1, (picks * mine.length) / n));
        const f = fams.find((x) => x.tiers.some((y) => fits(y.mod, t)));
        if (!f) return 0;
        const all = f.tiers.reduce((x, y) => x + weight.get(y.mod)!, 0);
        const good = f.tiers.reduce(
          (x, y) => x + (fits(y.mod, t) ? weight.get(y.mod)! : 0),
          0,
        );
        return (Math.min(1, picks / n) * good) / all;
      });
      this.wells.set(key, one);
    }
    return bone.echoes ? one.map((p) => 1 - (1 - p) ** 2) : one;
  }

  reveal(
    s: State,
    p: number,
    a: number,
    bone: {
      min: number;
      altered: boolean;
      lord: string | null;
      echoes: boolean;
    },
  ): Dist {
    const odds = this.well(bone, s.had, a).map((x, i) =>
      (s.blk >> i) & 1 ? 0 : x,
    );
    const sum = odds.reduce((x, y) => x + y, 0);
    const any = 1 - odds.reduce((x, y) => x * (1 - y), 1);
    const out: Dist = [];
    if (sum > 0)
      odds.forEach((x, i) => {
        if (x)
          out.push([
            (p * any * x) / sum,
            { ...s, had: s.had | (1 << i), des: 1 },
          ]);
      });
    if (any < 1)
      out.push([p * (1 - any), { ...this.junk(s, a, 1), des: 2 + a }]);
    return out;
  }

  /** The player takes off one useless mod of a side: first one that blocks a target. */
  pickOff(s: State, a: number): State {
    const next = this.junk(s, a, -1);
    const i = this.targets.findIndex(
      (_, n) => (s.blk >> n) & 1 && this.from[n] === a,
    );
    const marked = s.des === 2 + a;
    if (marked && (i < 0 || (this.desBlk >> i) & 1)) return this.unmark(next);
    if (i < 0) return next;
    return {
      ...next,
      blk: s.blk & ~(1 << i),
      crafted: s.crafted && !this.craftedTwin[i],
    };
  }

  /** Forgemarks take the place of useless mods, then all become Fractured mods at the Reforging Bench. */
  forge(s: State, min: number, counts: readonly [number, number]): Dist | null {
    if (!this.markable(s) || counts.some((n, a) => n > s.j[a]!)) return null;
    const missing = [0, 1].map(
      (a) =>
        this.side.filter((side, i) => side === a && !((s.had >> i) & 1)).length,
    );
    // Nothing to win on a side, or several that can't finish the item.
    const several = counts[0] + counts[1] > 1;
    if (
      counts.some((n, a) => (n && !missing[a]) || (several && n < missing[a]!))
    )
      return null;
    let start = s;
    const sides = counts.flatMap((n, a) => Array<number>(n).fill(a));
    for (const a of sides) start = this.pickOff(start, a);
    let dist: Dist = [[1, start]];
    for (const a of sides)
      dist = merge(
        dist.flatMap(([p, x]) => (x ? this.forgeOne(x, p, min, a) : [[p, x]])),
      );
    // The state keeps track of a single Fractured mod: several count only when they finish the item.
    return !several
      ? dist
      : dist.map(([p, x]) => [
          p,
          x && this.done(x) ? x : (null as unknown as State),
        ]);
  }

  private forgeOne(s: State, p: number, min: number, a: number): Dist {
    const { w, g } = this.info(min, s.had);
    // A lower tier of a target, once locked, keeps the target out for good.
    const lower = g.reduce(
      (sum, n, i) =>
        this.side[i] === a && !((s.blk >> i) & 1) ? sum + n : sum,
      0,
    );
    return this.add([[p, s]], min, SIDES[a]!).flatMap(([q, next]): Dist => {
      const got = next.had & ~s.had;
      if (got) return [[q, { ...next, f: Math.log2(got) + 1 }]];
      const bad = w[a] ? Math.min(q, (p * lower) / w[a]!) : 0;
      return [
        [q - bad, { ...next, f: LOCKED_JUNK + a }],
        [bad, null as unknown as State],
      ];
    });
  }

  /** A Bloodmark takes the place of a useless suffix. Like a Forgemark, what it becomes is counted as permanent. */
  bleed(s: State, options: ModDef[]): Dist | null {
    if (!this.markable(s) || !s.j[1]) return null;
    const next = this.pickOff(s, 1);
    const taken = new Set(
      this.targets.filter((_, i) => (s.had >> i) & 1).flatMap((t) => t.g),
    );
    const can = options.filter((m) => !m.g.some((g) => taken.has(g)));
    return can.length
      ? can.map((m): [number, State] => {
          const i = this.targets.findIndex((t) => fits(m, t));
          return [
            1 / can.length,
            i >= 0
              ? { ...next, had: next.had | (1 << i), f: i + 1 }
              : { ...this.junk(next, 1, 1), f: LOCKED_JUNK + 1 },
          ];
        })
      : null;
  }

  /** Marks only go on a Rare item here, and never next to a Fractured mod. */
  private markable(s: State): boolean {
    return s.r === 2 && !s.f && !this.fixed.length;
  }

  private build(actions: Action[], price: PriceOf): void {
    const { ds, item } = this;
    const by = new Map(actions.map((a) => [a.name, a]));
    const pool = poolOf(ds, item);
    const use = (
      name: string,
      omens: string[],
      run: (s: State, real: ItemMod[] | null) => Dist | null,
      times = 1,
    ) => {
      const action = by.get(name);
      const prices = [name, ...omens].map(price);
      if (
        !action ||
        prices.some((p) => p === null) ||
        (action.min && item.ilvl < action.min) ||
        (action.maxItemLevel && item.ilvl > action.maxItemLevel)
      )
        return;
      this.uses.push({
        use: { action, omens, times },
        cost: times * prices.reduce<number>((s, p) => s + p!, 0),
        run,
      });
    };
    const GRADES = ["", "Greater ", "Perfect "];
    const min = (n: string) => by.get(n)?.min ?? 0;
    for (const g of GRADES) {
      const tr = `${g}Orb of Transmutation`;
      const au = `${g}Orb of Augmentation`;
      const re = `${g}Regal Orb`;
      const ex = `${g}Exalted Orb`;
      const ch = `${g}Chaos Orb`;
      use(tr, [], (s) =>
        s.r === 0 ? this.add([[1, { ...s, r: 1 }]], min(tr)) : null,
      );
      use(au, [], (s) =>
        s.r === 1 && (this.open(s, 0) || this.open(s, 1))
          ? this.add([[1, s]], min(au))
          : null,
      );
      for (const side of [undefined, "p", "s"] as (Affix | undefined)[]) {
        const o = side === "p" ? "Sinistral" : "Dextral";
        use(re, side ? [`Omen of ${o} Coronation`] : [], (s) =>
          s.r === 1 ? this.add([[1, { ...s, r: 2 }]], min(re), side) : null,
        );
        const can = (s: State) =>
          s.r === 2 &&
          (side ? this.open(s, ix(side)) : this.open(s, 0) || this.open(s, 1));
        use(ex, side ? [`Omen of ${o} Exaltation`] : [], (s) =>
          can(s) ? this.add([[1, s]], min(ex), side) : null,
        );
        use(
          ex,
          [
            "Omen of Greater Exaltation",
            ...(side ? [`Omen of ${o} Exaltation`] : []),
          ],
          (s) =>
            can(s)
              ? this.add(this.add([[1, s]], min(ex), side), min(ex), side)
              : null,
        );
        use(ch, side ? [`Omen of ${o} Erasure`] : [], (s, real) => {
          const d = s.r === 2 ? this.drop(s, real, side) : [];
          return d.length ? this.add(d, min(ch)) : null;
        });
      }
      use(ch, ["Omen of Whittling"], (s, real) => {
        const d = s.r === 2 ? this.whittle(s, real) : [];
        return d.length ? this.add(d, min(ch)) : null;
      });
    }
    if (this.suffixRune)
      use(this.suffixRune, [], (s) =>
        s.r === 2 && !s.rune && !this.open(s, 1)
          ? [[1, { ...s, rune: true }]]
          : null,
      );
    use("Orb of Alchemy", [], (s) => {
      if (s.r === 2) return null;
      let d: Dist = [
        [1, { ...s, r: 2, had: 0, blk: 0, j: [0, 0], des: 0, crafted: false }],
      ];
      for (let i = 0; i < 4; i++) d = merge(this.add(d, 0));
      return d;
    });
    for (const side of [undefined, "p", "s"] as (Affix | undefined)[])
      use(
        "Orb of Annulment",
        side
          ? [`Omen of ${side === "p" ? "Sinistral" : "Dextral"} Annulment`]
          : [],
        (s, real) => {
          const d = s.r ? this.drop(s, real, side) : [];
          return d.length ? d : null;
        },
      );
    use("Orb of Annulment", ["Omen of Light"], (s) =>
      s.des > 1 ? [[1, this.unmark(this.junk(s, s.des - 2, -1))]] : null,
    );
    use("Fracturing Orb", [], (s) => {
      if (s.r !== 2 || s.f || this.fixed.length) return null;
      const t = this.targets
        .map((_, i) => i)
        .filter((i) => (s.had >> i) & 1 && !this.desOnly[i]);
      const junk = s.j[0] + s.j[1] - (s.des > 1 ? 1 : 0);
      const n =
        t.length +
        junk -
        (s.des === 1 && !this.desOnly.some((d, i) => d && (s.had >> i) & 1)
          ? 1
          : 0);
      if (n < 4) return null;
      return [
        ...t.map((i): [number, State] => [
          1 / (t.length + junk),
          { ...s, f: i + 1 },
        ]),
        ...(junk
          ? [
              [junk / (t.length + junk), null as unknown as State] as [
                number,
                State,
              ],
            ]
          : []),
      ];
    });
    // Items that are certain to bring one of the targets
    for (const name of new Set(
      pool.guaranteed
        .filter(([, i]) => this.targets.some((t) => fits(ds.mods[i]!, t)))
        .map(([n]) => n),
    )) {
      const sure = pool.guaranteed
        .filter(([n]) => n === name)
        .map(([, i]) => ds.mods[i]!);
      const info = ds.guaranteed[name];
      if (!info) continue;
      const hits = sure.map((m) => this.targets.findIndex((t) => fits(m, t)));
      if (sure.some((m, n) => hits[n]! >= 0 && m.l > item.ilvl)) continue; // a guaranteed mod above the item's level is not verified; the plan doesn't rely on it
      const crafted = info.crafted;
      const locks = info.fractured;
      const give = (s: State, p: number): Dist =>
        sure.map((m, n): [number, State] => {
          const i = hits[n]!;
          return [
            p / sure.length,
            i >= 0
              ? {
                  ...s,
                  had: s.had | (1 << i),
                  crafted: s.crafted || crafted,
                  f: locks && !s.f ? i + 1 : s.f,
                }
              : this.junk(s, ix(m.t!), 1),
          ];
        });
      const clash = (s: State) =>
        hits.some((i) => i >= 0 && ((s.had | s.blk) >> i) & 1) ||
        sure.some((m) =>
          this.targets.some(
            (t, i) => (s.had >> i) & 1 && t.g.some((g) => m.g.includes(g)),
          ),
        );
      if (info.upgradesMagic) {
        use(name, [], (s) =>
          s.r === 1 && !clash(s) ? give({ ...s, r: 2 }, 1) : null,
        );
        continue;
      }
      const sides = new Set(sure.map((m) => m.t!));
      const choice =
        by.get(name)?.group === "emotion"
          ? [undefined]
          : ([undefined, "p", "s"] as (Affix | undefined)[]);
      if (sides.size !== 1) {
        // Prefix or suffix, whatever has room after the removal. On the wrong side it blocks the target until it is gone.
        const land = (s: State, p: number): Dist => {
          const free = sure.flatMap((m, n) =>
            this.open(s, ix(m.t!)) ? [[m, hits[n]!] as const] : [],
          );
          return free.length
            ? free.map(([m, i]): [number, State] => [
                p / free.length,
                i >= 0
                  ? {
                      ...s,
                      had: s.had | (1 << i),
                      crafted: s.crafted || crafted,
                      f: locks ? i + 1 : s.f,
                    }
                  : locks
                    ? (null as unknown as State) /* locked on the wrong side: it blocks the target for good */
                    : {
                        ...this.junk(s, ix(m.t!), 1),
                        crafted: s.crafted || crafted,
                        blk: this.targets.reduce(
                          (b, t, n) =>
                            m.g.some((g) => t.g.includes(g)) ? b | (1 << n) : b,
                          s.blk,
                        ),
                      },
              ])
            : [[p, s]];
        };
        for (const side of choice)
          use(
            name,
            side
              ? [
                  `Omen of ${side === "p" ? "Sinistral" : "Dextral"} Crystallisation`,
                ]
              : [],
            (s, real) => {
              if (
                s.r !== 2 ||
                clash(s) ||
                (crafted && s.crafted && this.maxCrafted < 2) ||
                (locks && (s.f || this.fixed.length))
              )
                return null;
              const d = this.drop(s, real, side);
              return d.length ? d.flatMap(([p, x]) => land(x, p)) : null;
            },
          );
        continue;
      }
      const a = [...sides][0]!;
      for (const side of choice)
        use(
          name,
          side
            ? [
                `Omen of ${side === "p" ? "Sinistral" : "Dextral"} Crystallisation`,
              ]
            : [],
          (s, real) => {
            if (
              s.r !== 2 ||
              clash(s) ||
              (crafted && s.crafted && this.maxCrafted < 2) ||
              (locks && (s.f || this.fixed.length))
            )
              return null;
            const full = !this.open(s, ix(a));
            if (full && side && side !== a) return null;
            const d = this.drop(s, real, full ? a : side);
            return d.length ? d.flatMap(([p, x]) => give(x, p)) : null;
          },
        );
    }
    for (const mark of actions.filter(
      (x) => x.group === "mark" && x.fits(item.baseDef.k),
    )) {
      const vial = BLOODVIALS.find(([name]) => name === mark.name);
      if (vial) {
        const options = bloodforged(ds, item, vial[1]);
        if (options.some((m) => this.targets.some((t) => fits(m, t))))
          use(mark.name, [], (s) => this.bleed(s, options));
      } else if (!mark.name.startsWith("Sanguar"))
        for (const counts of FORGE_COUNTS)
          use(
            mark.name,
            [],
            (s) => this.forge(s, mark.min ?? 0, counts),
            counts[0] + counts[1],
          );
    }
    const bones = actions.filter(
      (x) => x.group === "abyss" && x.fits(item.baseDef.k),
    );
    const lords = new Set(
      this.targets
        .map((t) => LORDS.find(([l]) => t.n.includes(l)))
        .filter(Boolean) as [string, string][],
    );
    // A bone always takes the Mark of the Abyssal Lord away, so one that is wanted has to come after it.
    const mark = this.targets.findIndex((t) => t.g.includes("EssenceAbyss"));
    for (const b of bones) {
      const ancient = b.name.startsWith("Ancient");
      if (
        (ancient && item.ilvl < 40) ||
        (b.name.startsWith("Gnawed") && item.ilvl > 64)
      )
        continue;
      for (const side of [undefined, "p", "s"] as (Affix | undefined)[])
        for (const lord of [
          null,
          ...(b.omens.includes("Omen of the Liege") ? lords : []),
        ])
          for (const echoes of [false, true]) {
            const bone = {
              min: ancient ? 40 : 0,
              altered: b.name.startsWith("Altered"),
              lord: lord?.[0] ?? null,
              echoes,
            };
            use(
              b.name,
              [
                ...(side
                  ? [
                      `Omen of ${side === "p" ? "Sinistral" : "Dextral"} Necromancy`,
                    ]
                  : []),
                ...(lord ? [lord[1]] : []),
                ...(echoes ? ["Omen of Abyssal Echoes"] : []),
              ],
              (s, real) => {
                if (
                  s.r !== 2 ||
                  s.des ||
                  (mark >= 0 && ((s.had | s.blk) >> mark) & 1)
                )
                  return null;
                const open = SIDES.filter(
                  (a) => (!side || a === side) && this.open(s, ix(a)),
                );
                if (open.length)
                  return open.flatMap((a) =>
                    this.reveal(s, 1 / open.length, ix(a), bone),
                  );
                if (real)
                  return real.flatMap((m) =>
                    this.without(s, m, 1 / real.length).flatMap(([p, x]) =>
                      this.reveal(x, p, ix(side ?? m.affix!), bone),
                    ),
                  );
                return SIDES.filter((a) => !side || a === side).flatMap((a) => {
                  const d = this.drop(s, null, a);
                  const share = side
                    ? 1
                    : this.removables(s, ix(a)) /
                      (this.removables(s, 0) + this.removables(s, 1) || 1);
                  return d.flatMap(([p, x]) =>
                    this.reveal(x, p * share, ix(a), bone),
                  );
                });
              },
            );
          }
    }
  }

  removables(s: State, a: number): number {
    return (
      this.hadOn(s, a) +
      this.loose(s, a) -
      Number(s.f > 0 && this.side[s.f - 1] === a)
    );
  }

  key(s: State): number {
    return (
      (((((((s.r * 128 + s.had) * 128 + s.blk) * 6 + s.j[0]) * 6 + s.j[1]) * 4 +
        s.des) *
        2 +
        Number(s.crafted)) *
        10 +
        s.f) *
        2 +
      Number(s.rune)
    );
  }

  /** State of the real item. */
  start(item = this.item): State {
    const s: State = {
      r: item.rarity === "Rare" ? 2 : item.rarity === "Magic" ? 1 : 0,
      had: 0,
      blk: 0,
      j: [0, 0],
      des: 0,
      crafted: false,
      f: 0,
      rune: false,
    };
    for (const m of affixes(item)) {
      if (this.fixed.includes(m)) continue;
      const i = this.targets.findIndex((t) => fits(m.def, t));
      if (i >= 0) {
        s.had |= 1 << i;
        if (m.fractured) s.f = i + 1;
        if (m.desecrated) s.des = 1;
      } else {
        s.j[ix(m.affix!)]!++;
        if (m.desecrated) s.des = 2 + ix(m.affix!);
        this.targets.forEach((t, n) => {
          if (m.def?.g.some((g) => t.g.includes(g))) {
            s.blk |= 1 << n;
            if (m.desecrated && item === this.item) this.desBlk |= 1 << n;
          }
        });
      }
      if (m.crafted) s.crafted = true;
    }
    s.blk &= ~s.had;
    return s;
  }
}
const merge = (d: Dist): Dist => {
  const by = new Map<string, [number, State]>();
  for (const [p, s] of d) {
    const k =
      s &&
      `${s.r}|${s.had}|${s.blk}|${s.j}|${s.des}|${s.crafted}|${s.f}|${s.rune}`;
    const o = by.get(k);
    if (o) o[0] += p;
    else by.set(k, [p, s]);
  }
  return [...by.values()];
};

/** Packed table of state changes, and its solution. */
interface Edge {
  u: number;
  /** With the effort. */ cost: number;
  stay: number;
  to: Int32Array;
  p: Float64Array;
}
interface Graph {
  model: Model;
  states: State[];
  edges: Edge[][];
  goal: Uint8Array;
}

function explore(model: Model, first: State, real: boolean): Graph {
  const states: State[] = [];
  const index = new Map<number, number>();
  const edges: Edge[][] = [];
  const at = (s: State): number => {
    const k = model.key(s);
    let i = index.get(k);
    if (i === undefined) {
      i = states.length;
      index.set(k, i);
      states.push(s);
    }
    return i;
  };
  // The real item gets its own row: for the first step, the removal rule (Whittling for example) looks at the real mods of the item.
  if (real) states.push(first);
  else at(first);
  const mods = real ? affixes(model.item) : null;
  for (let n = 0; n < states.length; n++) {
    const s = states[n]!;
    const out: Edge[] = [];
    if (!model.done(s))
      model.uses.forEach((x, u) => {
        let gone: ItemMod[] | null = null;
        if (n === 0 && mods?.length) {
          const o = x.use.action.run(model.item, new Set(x.use.omens));
          if (o.blocked && o.blocked.key !== "pick_mod") return;
          gone = o.removes.length ? o.removes.map((r) => r.mod) : null;
        }
        const d = x.run(s, gone);
        if (!d) return;
        const sum = new Map<number, number>();
        for (const [p, t] of d)
          if (p > 0) {
            const i = t ? at(t) : DEAD;
            sum.set(i, (sum.get(i) ?? 0) + p);
          }
        const stay = sum.get(n) ?? 0;
        if (stay > 1 - 1e-9) return;
        sum.delete(n);
        out.push({
          u,
          cost: (x.cost + EFFORT) / (1 - stay),
          stay,
          to: Int32Array.from(sum.keys()),
          p: Float64Array.from([...sum.values()].map((p) => p / (1 - stay))),
        });
      });
    edges.push(out);
  }
  return {
    model,
    states,
    edges,
    goal: Uint8Array.from(states, (s) => Number(model.done(s))),
  };
}

interface Solution {
  v: Float64Array;
  b: Float64Array;
  best: Int32Array;
  lambda: number;
  /** Cost without the effort. */ money: number;
}
const RESTART = -2;
const NONE = -1;

/** Expected value with the chosen moves: (I - P) x = c. GMRES; the preconditioner is one Gauss-Seidel pass in the order of progress. */
function evaluate(
  g: Graph,
  best: Int32Array,
  c: Float64Array,
  x: Float64Array,
): void {
  const n = c.length;
  const M = 40;
  const start = new Int32Array(n + 1);
  const to: number[] = [];
  const pr: number[] = [];
  for (let s = 0; s < n; s++) {
    if (best[s]! >= 0) {
      const e = g.edges[s]![best[s]!]!;
      e.to.forEach((t, i) => {
        if (t >= 0) {
          to.push(t);
          pr.push(e.p[i]!);
        }
      });
    }
    start[s + 1] = to.length;
  }
  const T = Int32Array.from(to);
  const P = Float64Array.from(pr);
  const apply = (v: Float64Array, out: Float64Array) => {
    for (let s = 0; s < n; s++) {
      let y = v[s]!;
      for (let i = start[s]!, z = start[s + 1]!; i < z; i++)
        y -= P[i]! * v[T[i]!]!;
      out[s] = y;
    }
  };
  const pre = (v: Float64Array, out: Float64Array) => {
    for (let s = n - 1; s >= 0; s--) {
      let y = v[s]!;
      for (let i = start[s]!, z = start[s + 1]!; i < z; i++)
        if (T[i]! > s) y += P[i]! * out[T[i]!]!;
      out[s] = y;
    }
  };
  const norm = (a: Float64Array) => {
    let t = 0;
    for (let i = 0; i < n; i++) t += a[i]! * a[i]!;
    return Math.sqrt(t);
  };
  const stop = 1e-9 * norm(c);
  const V = Array.from({ length: M + 1 }, () => new Float64Array(n));
  const z = new Float64Array(n);
  const w = new Float64Array(n);
  for (let cycle = 0; cycle < 25; cycle++) {
    apply(x, w);
    const r = V[0]!;
    for (let i = 0; i < n; i++) r[i] = c[i]! - w[i]!;
    const size = norm(r);
    if (!(size > stop)) return;
    for (let i = 0; i < n; i++) r[i] = r[i]! / size;
    const H: number[][] = [];
    const cs: number[] = [];
    const sn: number[] = [];
    const e = [size];
    let k = 0;
    for (; k < M && Math.abs(e[k]!) > stop; k++) {
      pre(V[k]!, z);
      apply(z, w);
      const h: number[] = [];
      for (let i = 0; i <= k; i++) {
        const q = V[i]!;
        let d = 0;
        for (let m = 0; m < n; m++) d += w[m]! * q[m]!;
        h.push(d);
        for (let m = 0; m < n; m++) w[m] = w[m]! - d * q[m]!;
      }
      const tail = norm(w);
      const next = V[k + 1]!;
      for (let m = 0; m < n; m++) next[m] = tail ? w[m]! / tail : 0;
      for (let i = 0; i < k; i++) {
        const a = h[i]!;
        const b = h[i + 1]!;
        h[i] = cs[i]! * a + sn[i]! * b;
        h[i + 1] = -sn[i]! * a + cs[i]! * b;
      }
      const d = Math.hypot(h[k]!, tail) || 1e-300;
      cs.push(h[k]! / d);
      sn.push(tail / d);
      h[k] = d;
      e.push(-sn[k]! * e[k]!);
      e[k] = cs[k]! * e[k]!;
      H.push(h);
    }
    const y = new Array<number>(k).fill(0);
    for (let i = k - 1; i >= 0; i--) {
      let t = e[i]!;
      for (let m = i + 1; m < k; m++) t -= H[m]![i]! * y[m]!;
      y[i] = t / H[i]![i]!;
    }
    w.fill(0);
    for (let i = 0; i < k; i++) {
      const q = V[i]!;
      for (let m = 0; m < n; m++) w[m] = w[m]! + y[i]! * q[m]!;
    }
    pre(w, z);
    for (let m = 0; m < n; m++) x[m] = x[m]! + z[m]!;
  }
}

/**
 * Policy iteration. If base is given, the cost of dropping the item (lambda) comes out of the solution itself: a new white base + the
 * average cost from the start. If it isn't, it is a fixed penalty. Starting from the moves of a nearby solution (from) saves most of the work.
 */
function solve(
  g: Graph,
  lambda: number,
  base: number | null,
  from?: Solution | null,
): Solution {
  const n = g.states.length;
  const best = from?.best.slice() ?? new Int32Array(n).fill(RESTART);
  const v = new Float64Array(n);
  const b = new Float64Array(n);
  const a = new Float64Array(n);
  const c = new Float64Array(n);
  const d = new Float64Array(n);
  for (let s = 0; s < n; s++) if (g.goal[s]) best[s] = NONE;
  for (let round = 0; round < 80; round++) {
    for (let s = 0; s < n; s++) {
      const e = best[s]! >= 0 ? g.edges[s]![best[s]!]! : null;
      c[s] = e ? e.cost : 0;
      let x = best[s] === RESTART ? 1 : 0;
      if (e)
        for (let i = 0; i < e.to.length; i++) if (e.to[i]! < 0) x += e.p[i]!;
      d[s] = x;
    }
    evaluate(g, best, c, a);
    evaluate(g, best, d, b);
    if (base !== null && b[0]! < 1 - 1e-9)
      lambda = (base + a[0]!) / (1 - b[0]!);
    for (let s = 0; s < n; s++) v[s] = a[s]! + b[s]! * lambda;
    let moved = false;
    for (let s = n - 1; s >= 0; s--) {
      if (g.goal[s]) continue;
      let low = v[s]! * (1 - 1e-6) - 1e-9;
      let pick = best[s]!;
      if (lambda < low) {
        low = lambda;
        pick = RESTART;
      }
      const l = g.edges[s]!;
      for (let i = 0; i < l.length; i++)
        if (i !== best[s]) {
          const e = l[i]!;
          let x = e.cost;
          for (let k = 0; k < e.to.length && x < low; k++)
            x += e.p[k]! * (e.to[k]! < 0 ? lambda : v[e.to[k]!]!);
          if (x < low) {
            low = x;
            pick = i;
          }
        }
      if (pick !== best[s]) {
        best[s] = pick;
        moved = true;
      }
    }
    if (!moved) break;
  }
  // With the same moves, only the money
  for (let s = 0; s < n; s++) {
    const e = best[s]! >= 0 ? g.edges[s]![best[s]!]! : null;
    c[s] = e ? e.cost - EFFORT / (1 - e.stay) : 0;
  }
  evaluate(g, best, c, a);
  const bases = base === null ? 0 : 1 / Math.max(1e-12, 1 - b[0]!);
  const runs = base === null ? 1 : bases;
  return {
    v,
    b,
    best,
    lambda,
    money: a[0]! * runs + bases * ((base ?? FETCH) - FETCH),
  };
}

/** The white version of the item, on the same base. */
export const white = (item: Item): Item => ({
  ...item,
  rarity: "Normal",
  mods: item.mods.filter((m) => !m.affix),
  corrupted: false,
  sanctified: false,
  mirrored: false,
});
/** Rings and amulets that trade one side for the other, from The Fractured Lake: "Penumbra Ring". */
const LAKE_BASES: Array<[name: string, prefixes: number, suffixes: number]> = [
  ["Dusk", 1, -1],
  ["Gloam", -1, 1],
  ["Penumbra", 2, -2],
  ["Tenebrous", -2, 2],
];
/** Whether the base has the places for all the targets, once Rare. */
function holds(base: Item, targets: ModDef[]): boolean {
  const max = maxSlots(base, "Rare");
  for (const t of targets) {
    max[t.t!]--;
    const extra = extraPlaces(t);
    if (extra) max[extra[0]] += extra[1];
  }
  return max.p >= 0 && max.s >= 0;
}
/** The white base to start from: the item's own, else one with the places it lacks; null if none has them. */
function baseFor(ds: Dataset, own: Item, targets: ModDef[]): Item | null {
  const lake = LAKE_BASES.flatMap(([prefix, p, s]): Item[] => {
    const base = `${prefix} ${own.baseDef.k}`;
    const baseDef = ds.bases[base];
    const implicit: ItemMod = {
      affix: null,
      name: null,
      lines: [
        `${signed(p)} Prefix Modifiers allowed`,
        `${signed(s)} Suffix Modifiers allowed`,
      ],
      fractured: false,
      desecrated: false,
      crafted: false,
      pending: false,
      def: null,
    };
    return baseDef ? [{ ...own, base, baseDef, mods: [implicit] }] : [];
  });
  return [own, ...lake].find((base) => holds(base, targets)) ?? null;
}
const ONE_MORE_SUFFIX = "+1 Suffix Modifier allowed";
interface Socketed {
  item: Item;
  /** Socketed from the start: without them the item can't roll some targets. */
  now: string[];
  /** For one more suffix; can wait until the others are full. */
  later: string | null;
}
/** Adds the runes the targets need and the item lacks. */
function socket(ds: Dataset, item: Item, targets: ModDef[]): Socketed {
  const sources = allSources(ds, item);
  const needed = new Set(targets.flatMap((t) => sources.get(t)?.from ?? []));
  const missing = Object.keys(ds.runes).filter((name) => {
    const { line, kinds } = ds.runes[name]!;
    return kinds.includes(item.baseDef.k) && !item.runes.includes(line);
  });
  const now = missing.filter((name) => needed.has(name));
  const later = missing.find(
    (name) => ds.runes[name]!.line === ONE_MORE_SUFFIX,
  );
  return {
    item: withRunes(ds, item, now),
    now,
    later: later && !holds(item, targets) ? later : null,
  };
}
const withRunes = (ds: Dataset, item: Item, names: string[]): Item => ({
  ...item,
  runes: [...item.runes, ...names.map((name) => ds.runes[name]!.line)],
});
/** A new white base has none of the item's runes. */
const withoutRunes = (ds: Dataset, item: Item): Item => {
  const lines = new Set(Object.values(ds.runes).map((r) => r.line));
  return { ...item, runes: item.runes.filter((l) => !lines.has(l)) };
};
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** Average cost from a white base (with the price of the base); null if it can't be found. */
function fromWhite(g: Graph, base: number): Solution | null {
  let sol: Solution | null = null;
  for (let cap = 1e5; cap < 1e9; cap *= 100) {
    sol = solve(g, cap, base + FETCH, sol);
    if (sol.b[0]! < 1 - 1e-9) return sol;
  }
  return null;
}
/** Without ever dropping the item at hand. Dropping gets a big penalty; if it is still dropped, the target can't be reached. */
function onlyThis(g: Graph): Solution | null {
  let sol: Solution | null = null;
  for (let cap = 1e6; cap < 1e10; cap *= 100) {
    sol = solve(g, cap, null, sol);
    if (sol.b[0]! < 1e-7) return sol;
  }
  return null;
}

/** The best this item can do when a try can also spoil it for good. */
function byLuck(g: Graph, worth: number | null): Solution | null {
  let sol: Solution | null = null;
  for (const cap of [worth ?? 0, (worth ?? 0) * 10, 1e5, 1e7]) {
    if (!cap) continue;
    sol = solve(g, cap, null, sol);
    if (sol.best[0] !== RESTART && sol.b[0]! < 1 - 1e-9) return sol;
  }
  return null;
}

export interface RouteOptions {
  /** Price of a white item on the same base, in Exalted. */
  base: number;
}
export interface Plan {
  targets: ModDef[];
  /** With the item at hand, without ever dropping it. */ keep: Route | null;
  /** From a white base. */ fresh: Route | null;
  /** That white base; null: no base has the places for all the targets. */
  base: string | null;
  /** The cheaper of the two. */ better: "keep" | "fresh" | null;
  /** When nothing is certain to work with this item: the best try, and the chance that it works. */ luck?: {
    route: Route;
    p: number;
  };
}

export function planRoute(
  ds: Dataset,
  item: Item,
  targets: ModDef[],
  actions: Action[],
  price: PriceOf,
  o: RouteOptions,
): Plan {
  const closed =
    item.corrupted ||
    item.sanctified ||
    item.mirrored ||
    item.unidentified ||
    item.rarity === "Unique";
  const out: Plan = {
    targets,
    keep: null,
    fresh: null,
    base: null,
    better: null,
  };
  if (!targets.length || targets.length > MAX_TARGETS) return out;
  const costOf = (runes: string[]) =>
    runes.reduce((sum, name) => sum + (price(name) ?? NaN), 0);
  let own: Graph | null = null;
  const mine = socket(ds, item, targets);
  const mineCost = costOf(mine.now);
  const readMine = (sol: Solution) => read(own!, sol, mine.now, mineCost);
  if (!closed && !Number.isNaN(mineCost)) {
    const m = new Model(ds, mine.item, targets, actions, price, mine.later);
    own = explore(m, m.start(), true);
    const sol = onlyThis(own);
    if (sol) out.keep = readMine(sol);
  }
  const {
    item: blank,
    now,
    later,
  } = socket(ds, withoutRunes(ds, white(item)), targets);
  const full = later ? withRunes(ds, blank, [later]) : blank;
  const start = baseFor(ds, full, targets);
  if (start) out.base = start.base;
  if (start && !Number.isNaN(costOf(now))) {
    const base = { ...start, runes: blank.runes };
    const m = new Model(ds, base, targets, actions, price, later);
    const g = explore(m, m.start(), false);
    const w = fromWhite(g, o.base + costOf(now));
    if (w) out.fresh = read(g, w, now);
  }
  if (own && !out.keep) {
    const sol = byLuck(own, out.fresh?.cost ?? null);
    if (sol) out.luck = { route: readMine(sol), p: 1 - sol.b[0]! };
  }
  out.better =
    out.keep && (!out.fresh || out.keep.cost <= out.fresh.cost)
      ? "keep"
      : out.fresh
        ? "fresh"
        : null;
  return out;
}

/** Turns the policy into readable steps along the most likely progress. */
function read(g: Graph, sol: Solution, runes: string[], extra = 0): Route {
  const { model, states, edges } = g;
  const stages: Stage[] = [];
  const seen = new Set<number>();
  const list = (had: number) => model.targets.filter((_, i) => (had >> i) & 1);
  for (let s = 0; !g.goal[s] && stages.length < 16 && !seen.has(s);) {
    seen.add(s);
    if (sol.best[s]! < 0) {
      stages.push({
        use: null,
        hit: 1,
        have: list(states[s]!.had),
      });
      break;
    }
    const e = edges[s]![sol.best[s]!]!;
    const x = model.uses[e.u]!;
    const all = [...e.to].map((t, i) => ({ t, p: e.p[i]! * (1 - e.stay) }));
    const ahead = all.filter(
      (r) =>
        r.t >= 0 && sol.v[r.t]! < sol.v[s]! - 1e-9 && sol.best[r.t] !== RESTART,
    );
    const next = (ahead.length ? ahead : all.filter((r) => r.t >= 0)).reduce(
      (a, r) => (r.p > a.p ? r : a),
      { t: DEAD, p: 0 },
    );
    const good = ahead.length ? ahead : [next];
    const hit = good.reduce((c, r) => c + r.p, 0);
    stages.push({
      use: {
        name: x.use.action.name,
        omens: x.use.omens,
        times: x.use.times,
      },
      hit,
      have: next.t >= 0 ? list(states[next.t]!.had) : [],
    });
    if (next.t < 0) break;
    s = next.t;
  }
  return { runes, cost: sol.money + extra, stages };
}
