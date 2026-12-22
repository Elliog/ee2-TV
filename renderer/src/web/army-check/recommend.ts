// Army suggestion for one Conquerors battle: a local search over the player's
// grid, judged by the battle simulation. It starts at the required power and
// grows only while the losses stay above what the player accepts: Army Power
// beyond that makes the next enemy armies stronger.
import { armyPower, type Troop } from "./data";
import {
  matchup,
  strongOf,
  type Advantage,
  type EnemyStack,
  type Reason,
  type Row,
} from "./matchup";
import { forecast, SCENARIOS, type Forecast, type Stack } from "./battle";

export interface Pick {
  troop: Troop;
  count: number;
  /** 0..3 from the player's left; it faces the same enemy column */
  column: number;
  /** net matchup against the facing enemy, in doublings of damage (0 = even) */
  edge: number;
  reasons: Reason[];
  /** troops this cell is expected to lose */
  lost: number;
}

export interface Suggestion {
  /** the power aimed for */
  targetPower: number;
  /** power of the suggested army; below targetPower when the reserve is short */
  power: number;
  /** Army Power the battle is expected to cost */
  lostPower: number;
  /** simulated scenarios won, out of `scenarios` */
  wins: number;
  scenarios: number;
  front: Pick[];
  back: Pick[];
  /** share of the enemy power that comes from unrecognised stacks (0..1) */
  unknownShare: number;
  /** row II column left to the required siege weapon, if any */
  siegeColumn: number | null;
}

const COLUMNS = 4;
/**
 * where a required siege weapon stands in row II. The mission sets it and only
 * the battlefield shows it: third from the left in two filmed fights (the
 * endgame one included), second in one.
 */
const SIEGE_COLUMN = 2;
/** Required power when the window's own line was not read: 2/3 of Enemy Power in every battle seen */
const REQUIRED_SHARE = 2 / 3;
/** army sizes tried until one wins, in multiples of the target power */
const SIZES = [1, 1.15, 1.3, 1.5];
/** the search runs on a few scenarios; the army it keeps is judged on all */
const SEARCH_SCENARIOS = SCENARIOS.filter((_, i) => i % 4 === 0);
/** armies simulated per suggestion: bounds the time the overlay is held */
const MAX_TRIES = 2500;
/** what a cell costs for a ranged troop in row I or a melee troop in row II */
const ODD_ROW = 0.02;
/** what a row II stack costs with nobody in front of it */
const EXPOSED = 0.05;
/** what a cell costs for a troop at a disadvantage against the one it faces */
const OUTMATCHED = 0.03;
/**
 * what an army all at an advantage against the troops it faces gains: the game
 * shows those edges for sure, the simulated losses are far less certain
 */
const FAVOURED = 0.2;
/**
 * the shape of the armies that won on film: 38 to 68% of their power in melee
 * troops in row I, at most 30% in one cell. The simulation is not trusted
 * outside of it: it once put 95% of an army in one stack of casters.
 */
const MIN_FRONT = 0.4;
const MAX_CELL = 0.3;
const MISSHAPEN = 5;
/** widest gap between a cell's part of the army and an even one: no token stacks */
const MAX_WEIGHT = 4;
/** the game refuses an army under the required power: it outweighs any loss */
const SHORT_PENALTY = 50;
const OVERSIZE_PENALTY = 0.1;

/** Power to aim for: `margin` times the enemy's, never under the required one. */
export function targetPower(
  enemyPower: number,
  requiredPower: number | null,
  margin: number,
): number {
  return Math.max(
    requiredPower ?? Math.floor(enemyPower * REQUIRED_SHARE),
    Math.ceil(enemyPower * margin),
  );
}

const stackPower = (e: EnemyStack) =>
  e.troop ? e.count * armyPower(e.troop) : 0;

/** An unrecognised enemy fights like the toughest one recognised. */
function withStandIns(enemies: EnemyStack[]): Stack[] {
  const toughness = (t: Troop) => (t.life ?? 0) * (t.damage ?? 0);
  let toughest: Troop | null = null;
  for (const { troop } of enemies)
    if (troop && (!toughest || toughness(troop) > toughness(toughest)))
      toughest = troop;
  return enemies.flatMap((e) => {
    const troop = e.troop ?? toughest;
    return troop ? [{ ...e, troop }] : [];
  });
}

/** What a cell holds: a troop and its weight in the army's power. */
interface Cell {
  row: Row;
  column: number;
  troop: Troop | null;
  weight: number;
}

/**
 * Counts that reach `power` in proportion to the weights. A troop the reserve
 * runs out of leaves its part to the others.
 */
function fill(
  cells: Cell[],
  power: number,
  stock: (t: Troop) => number,
): Stack[] {
  const stacks = cells.flatMap(({ row, column, troop, weight }) =>
    troop ? [{ row, column, troop, weight, count: 0 }] : [],
  );
  const left = new Map(stacks.map((s) => [s.troop, stock(s.troop)]));
  let missing = power;
  while (missing > 0) {
    const open = stacks.filter((s) => left.get(s.troop)! > 0);
    if (!open.length) break;
    const total = open.reduce((s, o) => s + o.weight, 0);
    const share = missing / total;
    for (const s of open) {
      if (missing <= 0) break;
      const n = Math.min(
        left.get(s.troop)!,
        Math.max(1, Math.floor((share * s.weight) / armyPower(s.troop))),
      );
      s.count += n;
      left.set(s.troop, left.get(s.troop)! - n);
      missing -= n * armyPower(s.troop);
    }
  }
  return stacks.filter((s) => s.count > 0);
}

const powerOf = (army: Stack[]) =>
  army.reduce((s, a) => s + a.count * armyPower(a.troop), 0);

const lostPowerOf = (army: Stack[], f: Forecast) =>
  army.reduce((s, a, i) => s + f.lost[i] * a.count * armyPower(a.troop), 0);

/** How far an army is from the shape that won on film, in shares of its power. */
function misshape(army: Stack[], power: number): number {
  let front = 0;
  let over = 0;
  for (const s of army) {
    const share = (s.count * armyPower(s.troop)) / power;
    over += Math.max(0, share - MAX_CELL);
    if (s.row === "back") continue;
    // ranged troops die first in row I: none stood there
    if (s.troop.tags.includes("Ranged")) over += share;
    else front += share;
  }
  return Math.max(0, MIN_FRONT - front) + over;
}

/**
 * Losses to expect, 0..1, from the simulated share. The scenarios agree with
 * each other far more than with the game: over the four won fights filmed
 * without the player, the real share was 17 points lower to 48 points higher.
 */
export function lossRange(share: number): [low: number, high: number] {
  return [Math.max(0, share - 0.25), Math.min(1, share + 0.5)];
}

export function suggestArmy(opts: {
  enemies: EnemyStack[];
  enemyPower: number;
  requiredPower: number | null;
  /** size of the army to aim for, in multiples of the enemy power */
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
  const seen = opts.enemies.filter((e) => e.count > 0);
  const enemies = withStandIns(seen);
  const strong = strongOf(opts.advantages ?? []);
  const siegeColumn = opts.siege ? SIEGE_COLUMN : null;
  const stock = (t: Troop) =>
    opts.available ? (opts.available.get(t.id) ?? 0) : Infinity;
  const pool = opts.pool.filter((t) => stock(t) > 0);
  const facing = (s: { row: Row; column: number }) =>
    enemies.find((e) => e.row === s.row && e.column === s.column);

  const edges = new Map<string, number>();
  const edgeOf = (troop: Troop, enemy: Troop) => {
    const key = `${troop.id}>${enemy.id}`;
    let edge = edges.get(key);
    if (edge === undefined)
      edges.set(key, (edge = matchup(troop, enemy, strong).edge));
    return edge;
  };

  const simulate = (army: Stack[], scenarios = SCENARIOS) =>
    forecast({ army, enemies, advantages: opts.advantages }, scenarios);

  /** Lower is better: losses, defeats, missing power, odd placements, poor matchups. */
  const costOf = (army: Stack[], size: number, scenarios = SCENARIOS) => {
    const power = powerOf(army);
    if (!power) return Infinity;
    const f = simulate(army, scenarios);
    let cost =
      lostPowerOf(army, f) / power +
      (1 - f.wins / f.scenarios) +
      f.enemyLeft +
      MISSHAPEN * misshape(army, power) +
      SHORT_PENALTY * Math.max(0, 1 - power / size);
    for (const s of army) {
      const ranged = s.troop.tags.includes("Ranged");
      if (ranged === (s.row === "front")) cost += ODD_ROW;
      if (
        s.row === "back" &&
        !army.some((o) => o.row === "front" && o.column === s.column)
      )
        cost += EXPOSED;
      const enemy = facing(s);
      const edge = enemy ? edgeOf(s.troop, enemy.troop) : 0;
      if (edge < 0) cost += OUTMATCHED;
      else if (edge > 0)
        cost -= (FAVOURED * s.count * armyPower(s.troop)) / power;
    }
    return cost;
  };

  // Start: the largest reserves, melee in front and ranged behind.
  const cells: Cell[] = (["front", "back"] as const).flatMap((row) => {
    const fits = pool
      .filter((t) => t.tags.includes("Ranged") === (row === "back"))
      .sort((a, b) => stock(b) * armyPower(b) - stock(a) * armyPower(a) || 0);
    return Array.from({ length: COLUMNS }, (_, column) => ({
      row,
      column,
      troop: (fits.length ? fits : pool)[column % (fits.length || pool.length)],
      weight: 1,
    })).filter((c) => !(row === "back" && c.column === siegeColumn));
  });

  let tries = 0;
  /** Changes one thing at a time while the army gets better at this size. */
  const improve = (size: number, budget: number) => {
    const until = tries + budget;
    const judge = () => {
      tries++;
      return costOf(fill(cells, size, stock), size, SEARCH_SCENARIOS);
    };
    let cost = judge();
    /** keeps the change when it pays, else undoes it */
    const attempt = (change: () => void, undo: () => void) => {
      if (tries >= until) return;
      change();
      const c = judge();
      if (c < cost - 1e-6) {
        cost = c;
        better = true;
      } else undo();
    };
    let better = true;
    // out of budget, attempts do nothing and the pass ends the loop
    while (better) {
      better = false;
      for (const cell of cells) {
        for (const t of [...pool, null]) {
          const was = cell.troop;
          if (t === was) continue;
          attempt(
            () => (cell.troop = t),
            () => (cell.troop = was),
          );
        }
        for (const by of [1.6, 1 / 1.6]) {
          const was = cell.weight;
          if (was * by > MAX_WEIGHT || was * by < 1 / MAX_WEIGHT) continue;
          attempt(
            () => (cell.weight *= by),
            () => (cell.weight = was),
          );
        }
        for (const other of cells) {
          const swap = () => {
            [cell.troop, other.troop] = [other.troop, cell.troop];
            [cell.weight, other.weight] = [other.weight, cell.weight];
          };
          if (other.troop !== cell.troop) attempt(swap, swap);
        }
      }
    }
  };

  let army: Stack[] = [];
  if (enemies.length && pool.length) {
    let bestCost = Infinity;
    for (const times of SIZES) {
      const size = target * times;
      improve(size, times === 1 ? MAX_TRIES / 2 : MAX_TRIES / 10);
      const trial = fill(cells, size, stock);
      const f = simulate(trial);
      const cost = costOf(trial, target) + OVERSIZE_PENALTY * (times - 1);
      if (cost < bestCost) [army, bestCost] = [trial, cost];
      // won everywhere, or the reserve has no more to give
      if (f.wins === f.scenarios || powerOf(trial) < size) break;
    }
  }

  const result = simulate(army);
  const power = powerOf(army);
  const row = (r: Row): Pick[] =>
    army
      .map((s, i) => ({ s, lost: Math.round(result.lost[i] * s.count) }))
      .filter(({ s }) => s.row === r)
      .sort((a, b) => a.s.column - b.s.column)
      .map(({ s, lost }) => {
        const enemy = facing(s);
        return {
          troop: s.troop,
          count: s.count,
          column: s.column,
          ...(enemy
            ? matchup(s.troop, enemy.troop, strong)
            : { edge: 0, reasons: [] }),
          lost,
        };
      });
  const known = seen.reduce((s, e) => s + stackPower(e), 0);
  const unknown = opts.enemyPower > 0 ? 1 - known / opts.enemyPower : 0;
  return {
    targetPower: target,
    power,
    lostPower: lostPowerOf(army, result),
    wins: result.wins,
    scenarios: result.scenarios,
    front: row("front"),
    back: row("back"),
    unknownShare: Math.round(Math.max(0, unknown) * 100) / 100,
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
