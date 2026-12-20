// Army suggestion for one Conquerors battle, from per-cell duels on life and
// damage. Each player cell (row, column) fights the enemy cell it faces. A duel
// follows Lanchester's square law: a stack's strength is count^2 x life x
// damage, the stronger side wins and keeps sqrt(1 - weaker / stronger) of its
// troops. Life and damage carry the matchup (element, "Effective against",
// blocked ranged attacks, Intangible / Sturdy, the game's advantage pairs) and
// the buffs of each grid (Inspiring, Invigorating, Enduring, Spirit Guide,
// Unleashed, Vampiric). Each cell gets the troop that holds it within the
// accepted losses for the least Army Power: what is fielded beyond that only
// makes the next armies stronger. The army is then filled up to the required
// power, where it cuts losses the most.
// Not modelled: survivors helping other cells, Daze, Siphoned, Breaks Shields,
// elemental empowerment, back-line targeting, ranks, the player's own fighting.
import { armyPower, type Troop } from "./data";

type Row = "front" | "back";

export interface EnemyStack {
  /** null when the portrait is not recognised */
  troop: Troop | null;
  count: number;
  row: Row;
  column: number;
}

export interface Reason {
  /** i18n key suffix under army_check.reason */
  code: string;
  value?: string;
}

export interface Pick {
  troop: Troop;
  count: number;
  /** 0..3, facing the enemy cell of the same row and column */
  column: number;
  /** net matchup against the facing enemy, in doublings of damage (0 = even) */
  edge: number;
  reasons: Reason[];
  /** troops this cell is expected to lose; all of them when it loses its duel */
  lost: number;
}

export interface Suggestion {
  /** the power the battle requires */
  targetPower: number;
  /** power of the suggested army; below targetPower when the reserve is short */
  power: number;
  /** Army Power the duels are expected to cost */
  lostPower: number;
  /** cells expected to lose their duel */
  losing: number;
  front: Pick[];
  back: Pick[];
  /** share of the enemy power that comes from unrecognised stacks (0..1) */
  unknownShare: number;
  /** row II column left to the required siege weapon, if any */
  siegeColumn: number | null;
}

/** "strong deals more damage to weak" pairs of the game (ConquerorsTroopAdvantages), Regular ids */
export interface Advantage {
  strong: string;
  weak: string;
}

const ELEMENTS = ["Fire", "Cold", "Lightning"] as const;
const COLUMNS = 4;
/** Required power when the window's own line was not read: 2/3 of Enemy Power in every battle seen */
const REQUIRED_SHARE = 2 / 3;
/** Army Power a cell is short of its reserve weighs this much more than Army Power fielded */
const SHORT_PENALTY = 4;
const PASSES = 4;

export function damageElement(troop: Troop): string {
  for (const el of ELEMENTS) {
    if (troop.properties.some((p) => p.id === `Damage${el}`)) return el;
  }
  return "Physical";
}

function hasProp(troop: Troop, id: string): boolean {
  return troop.properties.some((p) => p.id === id);
}

/** Tags this troop is "Effective against" (EffectiveBeasts -> Beast, ...). */
export function effectiveAgainst(troop: Troop): string[] {
  const out: string[] = [];
  for (const p of troop.properties) {
    const m = /^Effective(\w+?)s?$/.exec(p.id);
    if (m) out.push(m[1]);
  }
  return out;
}

/** Only the description says so (Cultist Witch): no property in the game data. */
const explodesCorpses = (troop: Troop) =>
  /explodes (enemy )?corpses/i.test(troop.description);

function isFrontline(troop: Troop): boolean {
  return troop.tags.includes("Melee") || !troop.tags.includes("Ranged");
}

/** Ranks share their Regular troop's matchups. */
const regularId = (troop: Troop) =>
  troop.rank === "Regular" ? troop.id : troop.id.slice(0, -troop.rank.length);

type Strong = (a: Troop, b: Troop) => boolean;

/**
 * Damage multiplier of `att` on `def`, with what makes it. `intangible`: an
 * ally made `def` Intangible; `element`: what `att` deals, an ally's
 * empowerment included.
 */
export function damageFactor(
  att: Troop,
  def: Troop,
  strong: Strong = () => false,
  intangible = false,
  element = damageElement(att),
): { factor: number; reasons: Reason[] } {
  let factor = 1;
  const reasons: Reason[] = [];
  const apply = (f: number, code: string, value?: string) => {
    factor *= f;
    reasons.push(value === undefined ? { code } : { code, value });
  };
  const el = element;
  if (def.resistances.includes(`${el}Vulnerable`)) apply(2, "vulnerable", el);
  if (def.resistances.includes(`${el}Resistant`)) apply(0.5, "resisted", el);
  for (const tag of effectiveAgainst(att)) {
    if (def.tags.includes(tag)) apply(2, "effective", tag);
  }
  if (explodesCorpses(att) && def.tags.includes("Lightweight")) {
    apply(2, "corpses", "Lightweight");
  }
  if (att.tags.includes("Ranged") && hasProp(def, "BlocksRanged")) {
    apply(0.25, "blocked");
  }
  if (el === "Physical" && (intangible || hasProp(def, "Intangible")))
    apply(0.1, "tough");
  else if (el === "Physical" && hasProp(def, "Sturdy")) apply(0.5, "tough");
  if (strong(att, def) && factor < 2) {
    factor = 2;
    reasons.push({ code: "advantage" });
  }
  return { factor, reasons };
}

function strongOf(advantages: Advantage[]): Strong {
  const pairs = new Set(advantages.map((a) => `${a.strong}>${a.weak}`));
  return (a, b) => pairs.has(`${regularId(a)}>${regularId(b)}`);
}

const GOOD = new Set(["vulnerable", "effective", "corpses", "advantage"]);

/** Net matchup of `troop` against `enemy`, in doublings, and its reasons from `troop`'s side. */
export function matchup(
  troop: Troop,
  enemy: Troop,
  strong: Strong = () => false,
): { edge: number; reasons: Reason[] } {
  const ours = damageFactor(troop, enemy, strong);
  const theirs = damageFactor(enemy, troop, strong);
  const reasons = [...ours.reasons];
  for (const r of theirs.reasons) {
    // what helps the enemy hurts us, and the other way round
    reasons.push({
      code: GOOD.has(r.code) ? "countered" : "protected",
      value: r.value ?? r.code,
    });
  }
  return {
    edge: Math.log2(ours.factor) - Math.log2(theirs.factor),
    reasons,
  };
}

/** The troops with the best matchup against `enemy`, whatever the reserve holds. */
export function bestCounters(
  enemy: Troop,
  troops: Troop[],
  advantages: Advantage[] = [],
  n = 3,
): Array<{ troop: Troop; edge: number; reasons: Reason[] }> {
  const strong = strongOf(advantages);
  return troops
    .map((troop) => ({ troop, ...matchup(troop, enemy, strong) }))
    .filter((c) => c.edge > 0)
    .sort((a, b) => b.edge - a.edge || armyPower(b.troop) - armyPower(a.troop))
    .slice(0, n);
}

// --- Grid buffs ---------------------------------------------------------------

interface Slot {
  row: Row;
  column: number;
}
interface Placed extends Slot {
  troop: Troop;
}
/** Multipliers a placed troop gets from its own grid. */
interface Mods {
  damage: number;
  life: number;
  intangible: boolean;
  /** damage element, an ally's empowerment included */
  element: string;
}

const NO_MODS = (troop: Troop): Mods => ({
  damage: 1,
  life: 1,
  intangible: false,
  element: damageElement(troop),
});

const same = (a: Slot, b: Slot) => a.row === b.row && a.column === b.column;
/** directly in front of, behind, left or right of */
const adjacent = (a: Slot, b: Slot) =>
  a.row === b.row ? Math.abs(a.column - b.column) === 1 : a.column === b.column;
/** anywhere in a straight line in those four directions */
const aligned = (a: Slot, b: Slot) =>
  !same(a, b) && (a.row === b.row || a.column === b.column);
/** `taker` is the ally in front of `giver` */
const inFront = (giver: Slot, taker: Slot) =>
  giver.row === "back" &&
  taker.row === "front" &&
  giver.column === taker.column;

/**
 * Buffs of one side's grid, as the game's ConquerorsTroopProperties and
 * KeywordPopups define them: Inspired 50% more damage (Aligned allies),
 * Invigorated 100% more damage (ally in front), Endurance 50% more life
 * (Adjacent allies), Spirit Guide makes the ally in front Intangible, melee
 * empowerment gives Adjacent melee allies the Fire / Lightning Damage property
 * (taken here by physical troops only). Vampiric works for the player's army
 * only (patch 1.0.0c notes: "no longer applies to vampires in the enemy army").
 */
export function gridMods(grid: Placed[], player: boolean): Mods[] {
  const vampires = grid.filter((g) => hasProp(g.troop, "Vampiric")).length;
  return grid.map((g) => {
    const from = (id: string, near: (giver: Slot, taker: Slot) => boolean) =>
      grid.some((o) => o !== g && hasProp(o.troop, id) && near(o, g));
    let damage = hasProp(g.troop, "HitsTwice") ? 2 : 1;
    let life = 1;
    if (from("MotivatingPercent", aligned)) damage *= 1.5;
    if (from("BuffsAllies", inFront)) damage *= 2;
    if (from("BuffAlliedLife", adjacent)) life *= 1.5;
    if (
      hasProp(g.troop, "Unleashed") &&
      !grid.some((o) => o !== g && adjacent(o, g))
    ) {
      damage *= 2;
      life *= 2;
    }
    if (player && hasProp(g.troop, "Vampiric")) {
      const v = 1 + 0.2 * (vampires - 1);
      damage *= v;
      life *= v;
    }
    let element = damageElement(g.troop);
    if (element === "Physical" && g.troop.tags.includes("Melee")) {
      if (from("EmpowersMeleeWithFire", adjacent)) element = "Fire";
      else if (from("EmpowersWithLightning", adjacent)) element = "Lightning";
    }
    return {
      damage,
      life,
      intangible: from("AlliesIntangible", inFront),
      element,
    };
  });
}

// --- Duels --------------------------------------------------------------------

interface Side {
  troop: Troop;
  mods: Mods;
}

/** life x damage of one unit, before any multiplier */
const baseStrength = (t: Troop) => (t.life ?? 0) * (t.damage ?? 0);

/** Strength of one unit of `a` against `b`: life x damage, every multiplier included. */
function unitStrength(a: Side, b: Side, strong: Strong): number {
  const { factor } = damageFactor(
    a.troop,
    b.troop,
    strong,
    b.mods.intangible,
    a.mods.element,
  );
  return baseStrength(a.troop) * a.mods.life * a.mods.damage * factor;
}

/** Share of its troops the winner loses, when the loser has `ratio` of its strength; 1 when ratio >= 1. */
export function lossShare(ratio: number): number {
  return ratio >= 1 ? 1 : 1 - Math.sqrt(1 - ratio);
}

/** Units of `ours` that keep losses at `maxLoss` against `count` of `theirs`. */
function unitsNeeded(
  ours: Side,
  theirs: Side,
  count: number,
  maxLoss: number,
  strong: Strong,
): number {
  const ratio = 1 - (1 - maxLoss) ** 2;
  const o = unitStrength(ours, theirs, strong);
  const e = unitStrength(theirs, ours, strong);
  return o > 0 ? Math.ceil(count * Math.sqrt(e / (ratio * o))) : Infinity;
}

/** Units `count` of `ours` lose against `enemyCount` of `theirs`. */
function unitsLost(
  ours: Side,
  count: number,
  theirs: Side,
  enemyCount: number,
  strong: Strong,
): number {
  if (count <= 0) return 0;
  const o = count ** 2 * unitStrength(ours, theirs, strong);
  const e = enemyCount ** 2 * unitStrength(theirs, ours, strong);
  return count * lossShare(o > 0 ? e / o : Infinity);
}

/** Expected losses of a placed army against an enemy grid, per player cell. */
export function battleLosses(opts: {
  army: Array<Placed & { count: number }>;
  enemies: EnemyStack[];
  advantages?: Advantage[];
}): number[] {
  const strong = strongOf(opts.advantages ?? []);
  const foes = opts.enemies.filter(
    (e): e is EnemyStack & { troop: Troop } => !!e.troop && e.count > 0,
  );
  const foeMods = gridMods(foes, false);
  const mods = gridMods(opts.army, true);
  return opts.army.map((a, i) => {
    const j = foes.findIndex((e) => same(e, a));
    if (j < 0) return 0;
    return Math.round(
      unitsLost(
        { troop: a.troop, mods: mods[i] },
        a.count,
        { troop: foes[j].troop, mods: foeMods[j] },
        foes[j].count,
        strong,
      ),
    );
  });
}

// --- Suggestion ---------------------------------------------------------------

export function targetPower(
  enemyPower: number,
  requiredPower: number | null,
): number {
  return requiredPower ?? Math.floor(enemyPower * REQUIRED_SHARE);
}

const stackPower = (e: EnemyStack) =>
  e.troop ? e.count * armyPower(e.troop) : 0;

/** The siege weapon takes the row II cell facing the weakest enemy there. */
function siegeColumnOf(enemies: EnemyStack[]): number {
  const power = (c: number) =>
    enemies
      .filter((e) => e.row === "back" && e.column === c)
      .reduce((s, e) => s + stackPower(e), 0);
  let best = 0;
  for (let c = 1; c < COLUMNS; c++) if (power(c) < power(best)) best = c;
  return best;
}

interface Duel extends Slot {
  enemy: Troop;
  count: number;
  mods: Mods;
  candidates: Troop[];
}

export function suggestArmy(opts: {
  enemies: EnemyStack[];
  enemyPower: number;
  requiredPower: number | null;
  /** losses accepted per cell, 0..1 */
  maxLoss: number;
  /** troops the player may field */
  pool: Troop[];
  /** troop id -> count in the reserve; null = no limit */
  available?: Map<string, number> | null;
  /** the mission requires a siege weapon: it takes a row II cell */
  siege?: boolean;
  advantages?: Advantage[];
}): Suggestion {
  const target = targetPower(opts.enemyPower, opts.requiredPower);
  const enemies = opts.enemies.filter((e) => e.count > 0);
  const knownPower = enemies.reduce((s, e) => s + stackPower(e), 0);
  const unknownShare =
    opts.enemyPower > 0 ? Math.max(0, 1 - knownPower / opts.enemyPower) : 0;
  const strong = strongOf(opts.advantages ?? []);
  const siegeColumn = opts.siege ? siegeColumnOf(enemies) : null;
  const stock = (t: Troop) => opts.available?.get(t.id) ?? Infinity;
  const pool = opts.pool.filter((t) => stock(t) > 0);

  // An unrecognised enemy fights like the toughest one recognised.
  const known = enemies.filter(
    (e): e is EnemyStack & { troop: Troop } => !!e.troop,
  );
  const standIn = known.reduce<Troop | null>(
    (best, e) =>
      !best || baseStrength(e.troop) > baseStrength(best) ? e.troop : best,
    null,
  );
  const foes = standIn
    ? enemies
        .filter((e) => !(e.row === "back" && e.column === siegeColumn))
        .map((e) => ({ ...e, troop: e.troop ?? standIn }))
    : [];
  const foeMods = gridMods(foes, false);
  const duels: Duel[] = foes.map((e, i) => {
    const suited = pool.filter((t) => isFrontline(t) === (e.row === "front"));
    return {
      row: e.row,
      column: e.column,
      enemy: e.troop,
      count: e.count,
      mods: foeMods[i],
      candidates: suited.length ? suited : pool,
    };
  });

  /** units each duel needs with these troops, and what that costs */
  const evaluate = (troops: Troop[]) => {
    const mods = gridMods(
      duels.map((d, i) => ({ ...d, troop: troops[i] })),
      true,
    );
    const needs = duels.map((d, i) =>
      unitsNeeded(
        { troop: troops[i], mods: mods[i] },
        { troop: d.enemy, mods: d.mods },
        d.count,
        opts.maxLoss,
        strong,
      ),
    );
    const demand = new Map<Troop, number>();
    needs.forEach((n, i) =>
      demand.set(troops[i], (demand.get(troops[i]) ?? 0) + n),
    );
    let cost = 0;
    for (const [t, n] of demand) {
      cost += armyPower(t) * (n + SHORT_PENALTY * Math.max(0, n - stock(t)));
    }
    return { mods, needs, demand, cost };
  };

  // Each cell its cheapest holder alone, then one cell at a time while the
  // whole grid gets cheaper: buffs and the shared reserve count from there.
  const troops = duels.map((d) => {
    let best = d.candidates[0];
    let bestCost = Infinity;
    for (const t of d.candidates) {
      const n = unitsNeeded(
        { troop: t, mods: NO_MODS(t) },
        { troop: d.enemy, mods: d.mods },
        d.count,
        opts.maxLoss,
        strong,
      );
      const cost =
        armyPower(t) * (n + SHORT_PENALTY * Math.max(0, n - stock(t)));
      if (cost < bestCost) [best, bestCost] = [t, cost];
    }
    return best;
  });
  if (troops.every(Boolean)) {
    let cost = evaluate(troops).cost;
    for (let pass = 0, better = true; better && pass < PASSES; pass++) {
      better = false;
      duels.forEach((d, i) => {
        for (const t of d.candidates) {
          if (t === troops[i]) continue;
          const was = troops[i];
          troops[i] = t;
          const c = evaluate(troops).cost;
          if (c < cost - 1e-9) {
            cost = c;
            better = true;
          } else troops[i] = was;
        }
      });
    }
  }

  const picks: Array<Pick & { row: Row; duel: Duel | null; mods: Mods }> = [];
  if (troops.every(Boolean)) {
    const { mods, needs, demand } = evaluate(troops);
    duels.forEach((d, i) => {
      const t = troops[i];
      // a short reserve splits what it has across the troop's cells
      const share = Math.min(1, stock(t) / demand.get(t)!);
      picks.push({
        troop: t,
        count: Math.floor(needs[i] * share),
        column: d.column,
        row: d.row,
        ...matchup(t, d.enemy, strong),
        lost: 0,
        duel: d,
        mods: mods[i],
      });
    });
  }
  const used = (t: Troop) =>
    picks.filter((p) => p.troop === t).reduce((s, p) => s + p.count, 0);
  const lostOf = (p: (typeof picks)[number], count = p.count) =>
    p.duel
      ? unitsLost(
          { troop: p.troop, mods: p.mods },
          count,
          { troop: p.duel.enemy, mods: p.duel.mods },
          p.duel.count,
          strong,
        )
      : 0;

  // Up to the required power, one unit at a time where it saves the most losses.
  let power = picks.reduce((s, p) => s + p.count * armyPower(p.troop), 0);
  while (power < target) {
    let best: (typeof picks)[number] | null = null;
    let bestGain = -Infinity;
    for (const p of picks) {
      if (used(p.troop) >= stock(p.troop)) continue;
      // units saved per unit added: the same in Army Power
      const gain = lostOf(p) - lostOf(p, p.count + 1);
      if (gain > bestGain) [best, bestGain] = [p, gain];
    }
    if (!best) break;
    const step = Math.max(
      1,
      Math.min(
        stock(best.troop) - used(best.troop),
        Math.ceil((target - power) / armyPower(best.troop) / 4),
      ),
    );
    best.count += step;
    power += step * armyPower(best.troop);
  }
  // Still short: what the reserve has left goes to the cells facing nobody.
  const taken = (r: Row, c: number) =>
    (r === "back" && c === siegeColumn) ||
    picks.some((p) => p.row === r && p.column === c);
  for (const r of ["front", "back"] as const) {
    for (let c = 0; c < COLUMNS && power < target; c++) {
      if (taken(r, c)) continue;
      const left = (t: Troop) => (stock(t) - used(t)) * armyPower(t);
      const t = pool
        .filter((t) => isFrontline(t) === (r === "front") && left(t) > 0)
        .sort((a, b) => left(b) - left(a))[0];
      if (!t) continue;
      const count = Math.min(
        stock(t) - used(t),
        Math.ceil((target - power) / armyPower(t)),
      );
      const mods = NO_MODS(t);
      picks.push({
        troop: t,
        count,
        column: c,
        row: r,
        edge: 0,
        reasons: [],
        lost: 0,
        duel: null,
        mods,
      });
      power += count * armyPower(t);
    }
  }
  for (const p of picks) p.lost = Math.round(lostOf(p));

  const live = picks.filter((p) => p.count > 0);
  const row = (r: Row): Pick[] =>
    live
      .filter((p) => p.row === r)
      .sort((a, b) => a.column - b.column)
      .map(({ troop, count, column, edge, reasons, lost }) => ({
        troop,
        count,
        column,
        edge,
        reasons,
        lost,
      }));
  return {
    targetPower: target,
    power,
    lostPower: live.reduce((s, p) => s + p.lost * armyPower(p.troop), 0),
    losing: live.filter((p) => p.lost >= p.count).length,
    front: row("front"),
    back: row("back"),
    unknownShare: Math.round(Math.min(1, unknownShare) * 100) / 100,
    siegeColumn,
  };
}

/** Sum of count x power: the game's Enemy Power for a fully known grid. */
export function gridPower(enemies: EnemyStack[]): number | null {
  let sum = 0;
  for (const e of enemies) {
    if (!e.troop) return null;
    sum += e.count * armyPower(e.troop);
  }
  return sum;
}
