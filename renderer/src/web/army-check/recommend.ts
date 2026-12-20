// Army suggestion for one Conquerors battle. A heuristic, not a battle
// simulation. Each of the player's cells (row, column) fights the enemy cell
// it faces (same row, same column) first: it gets the troop with the best net
// matchup against that enemy from the game data (damage element vs
// resistances, "Effective against", the game's own advantage pairs, blocked
// ranged attacks, physical damage reduction, corpse explosions), never one at
// a disadvantage when another troop can take the cell. A troop may fill
// several cells. Each cell gets the share of the target power its facing
// enemy holds.
import { armyPower, type Troop } from "./data";

export interface EnemyStack {
  /** null when the portrait is not recognised */
  troop: Troop | null;
  count: number;
  row: "front" | "back";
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
}

export interface Suggestion {
  targetPower: number;
  /** power of the suggested army; below targetPower when the reserve is short */
  power: number;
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
/** the rest of the enemy grid counts this much against the facing enemy */
const OTHERS_WEIGHT = 0.15;
/** a troop the reserve holds less than this share of a cell's power of would waste the cell */
const MIN_CELL_SHARE = 0.75;
/**
 * Power a troop needs to hold a cell, given its matchup there: an edge of one
 * doubling (twice the damage dealt, or half the damage taken) needs 1/sqrt(2)
 * of the power. Capped at two doublings either way. Decides who may take a
 * cell; the cell is still filled up to its full share when the reserve allows.
 */
const needFor = (need: number, edge: number) =>
  need / 2 ** (Math.max(-2, Math.min(2, edge)) / 2);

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

export function targetPower(
  enemyPower: number,
  requiredPower: number | null,
  margin: number,
): number {
  return Math.ceil(Math.max(requiredPower ?? 0, enemyPower * margin));
}

type Strong = (a: Troop, b: Troop) => boolean;

/** Damage multiplier of `att` on `def`, with what makes it. */
export function damageFactor(
  att: Troop,
  def: Troop,
  strong: Strong = () => false,
): { factor: number; reasons: Reason[] } {
  let factor = 1;
  const reasons: Reason[] = [];
  const apply = (f: number, code: string, value?: string) => {
    factor *= f;
    reasons.push(value === undefined ? { code } : { code, value });
  };
  const el = damageElement(att);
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
  if (el === "Physical" && hasProp(def, "Intangible")) apply(0.1, "tough");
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

const stackPower = (e: EnemyStack) =>
  e.troop ? e.count * armyPower(e.troop) : 0;

interface Cell {
  row: "front" | "back";
  column: number;
  facing: EnemyStack | null;
  weight: number;
}

/** The player's cells, the enemy each faces and the share of the power each needs. */
function cellsOf(enemies: EnemyStack[], siegeColumn: number | null): Cell[] {
  const known = enemies.filter((e) => e.troop);
  const mean = known.length
    ? known.reduce((s, e) => s + stackPower(e), 0) / known.length
    : 1;
  const cells: Cell[] = [];
  for (const row of ["front", "back"] as const) {
    for (let column = 0; column < COLUMNS; column++) {
      if (row === "back" && column === siegeColumn) continue;
      const facing =
        enemies.find((e) => e.row === row && e.column === column) ?? null;
      // an unrecognised enemy counts as an average one, an empty cell as half of one
      const weight = facing
        ? facing.troop
          ? stackPower(facing)
          : mean
        : mean / 2;
      cells.push({ row, column, facing, weight });
    }
  }
  return cells;
}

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

export function suggestArmy(opts: {
  enemies: EnemyStack[];
  enemyPower: number;
  requiredPower: number | null;
  margin: number;
  /** troops the player may field */
  pool: Troop[];
  /** troop id -> count in the reserve; null = no limit */
  available?: Map<string, number> | null;
  /** the mission requires a siege weapon: it takes a row II cell */
  siege?: boolean;
  advantages?: Advantage[];
}): Suggestion {
  const target = targetPower(opts.enemyPower, opts.requiredPower, opts.margin);
  const enemies = opts.enemies.filter((e) => e.count > 0);
  const knownPower = enemies.reduce((s, e) => s + stackPower(e), 0);
  const unknownShare =
    opts.enemyPower > 0 ? Math.max(0, 1 - knownPower / opts.enemyPower) : 0;

  const strong = strongOf(opts.advantages ?? []);
  const siegeColumn = opts.siege ? siegeColumnOf(enemies) : null;
  const cells = cellsOf(enemies, siegeColumn);
  const totalWeight = cells.reduce((s, c) => s + c.weight, 0);
  const known = enemies.filter((e) => e.troop);

  const left = new Map<string, number>();
  const remaining = (t: Troop) =>
    left.get(t.id) ?? opts.available?.get(t.id) ?? Infinity;

  const picks: Array<Pick & { row: "front" | "back"; score: number }> = [];
  // The strongest enemies get their counter first; cells facing nobody last.
  const order = [...cells].sort(
    (a, b) => Number(!a.facing) - Number(!b.facing) || b.weight - a.weight,
  );
  for (const cell of order) {
    const need = (target * cell.weight) / totalWeight;
    const free = opts.pool.filter((t) => remaining(t) > 0);
    const suited = free.filter(
      (t) => isFrontline(t) === (cell.row === "front"),
    );
    const rest = known.filter((e) => e !== cell.facing);
    const restPower = rest.reduce((s, e) => s + stackPower(e), 0);
    const scored = (suited.length ? suited : free).map((troop) => {
      const face = cell.facing?.troop
        ? matchup(troop, cell.facing.troop, strong)
        : { edge: 0, reasons: [] };
      const restEdge = restPower
        ? rest.reduce(
            (s, e) =>
              s +
              (stackPower(e) / restPower) *
                matchup(troop, e.troop!, strong).edge,
            0,
          )
        : 0;
      return {
        troop,
        ...face,
        score: face.edge + OTHERS_WEIGHT * restEdge,
        capacity: remaining(troop) * armyPower(troop),
        need: needFor(need, face.edge),
      };
    });
    // A counter the reserve holds few of still takes a cell it can hold.
    const enough = scored.filter((s) => s.capacity >= s.need * MIN_CELL_SHARE);
    const pool = enough.length ? enough : scored;
    const fair = pool.filter((s) => s.edge >= 0);
    const best = (fair.length ? fair : pool).sort(
      (a, b) =>
        b.score - a.score ||
        Math.min(b.capacity, b.need) - Math.min(a.capacity, a.need),
    )[0];
    if (!best) continue;
    const count = Math.min(
      remaining(best.troop),
      Math.max(1, Math.ceil(need / armyPower(best.troop))),
    );
    left.set(best.troop.id, remaining(best.troop) - count);
    picks.push({
      troop: best.troop,
      count,
      column: cell.column,
      row: cell.row,
      edge: best.edge,
      reasons: best.reasons,
      score: best.score,
    });
  }

  // What a short cell misses goes to the best matchups that have troops left.
  let missing =
    target - picks.reduce((s, p) => s + p.count * armyPower(p.troop), 0);
  for (const p of [...picks].sort((a, b) => b.score - a.score)) {
    if (missing <= 0) break;
    const add = Math.min(
      remaining(p.troop),
      Math.ceil(missing / armyPower(p.troop)),
    );
    if (add <= 0) continue;
    p.count += add;
    left.set(p.troop.id, remaining(p.troop) - add);
    missing -= add * armyPower(p.troop);
  }

  const row = (r: "front" | "back"): Pick[] =>
    picks
      .filter((p) => p.row === r)
      .sort((a, b) => a.column - b.column)
      .map(({ troop, count, column, edge, reasons }) => ({
        troop,
        count,
        column,
        edge,
        reasons,
      }));
  return {
    targetPower: target,
    power: picks.reduce((s, p) => s + p.count * armyPower(p.troop), 0),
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
