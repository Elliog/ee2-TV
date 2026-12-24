// Army suggestion for one Conquerors battle: a local search over the player's
// grid, judged by the battle simulation. It starts at the required power and
// grows only while the losses stay above what the player accepts: Army Power
// beyond that makes the next enemy armies stronger.
import { armyPower, type Troop } from "./data";
import {
  type Advantage,
  type EnemyStack,
  type Reason,
  type Row,
} from "./matchup";
import { arrows } from "./arrows";
import {
  fightingStat,
  forecast,
  inFront,
  SCENARIOS,
  type Forecast,
  type Stack,
} from "./battle";

export interface Pick {
  troop: Troop;
  count: number;
  /** 0..3 from the player's left; it faces the same enemy column */
  column: number;
  /** the game's arrows on the battlefield, -2..2 */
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
/**
 * what one arrow on a whole army is worth, up for us or down for the enemy: the
 * game shows them for sure, the simulated losses are far less certain
 */
const FAVOURED = 0.15;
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

const isRanged = (t: Troop) => t.tags.includes("Ranged");

const stackPower = (e: EnemyStack) =>
  e.troop ? e.count * armyPower(e.troop) : 0;

/** An unrecognised enemy fights like the toughest one recognised. */
function withStandIns(enemies: EnemyStack[]): Stack[] {
  const toughness = (t: Troop) =>
    fightingStat(t, "life") * fightingStat(t, "damage");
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

/** Matchups of an army, weighed by the power of its stacks; the fight counts its buffs. */
function meanMatchup(own: Stack[], foes: Stack[]): number {
  const drawn = arrows(own, foes);
  return (
    own.reduce(
      (s, a, i) => s + drawn[i].matchup * a.count * armyPower(a.troop),
      0,
    ) / (powerOf(own) || 1)
  );
}

/** How far an army is from the shape that won on film, in shares of its power. */
function misshape(army: Stack[], power: number): number {
  let front = 0;
  let over = 0;
  for (const s of army) {
    const share = (s.count * armyPower(s.troop)) / power;
    over += Math.max(0, share - MAX_CELL);
    if (s.row === "back") continue;
    // ranged troops die first in row I: none stood there
    if (isRanged(s.troop)) over += share;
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

/** What the search works with: the enemy it faces and the troops it may use. */
interface Search {
  enemies: Stack[];
  advantages?: Advantage[];
  pool: Troop[];
  /** troops left in the reserve */
  stock: (t: Troop) => number;
}

const simulate = (on: Search, army: Stack[], scenarios = SCENARIOS) =>
  forecast({ army, enemies: on.enemies, advantages: on.advantages }, scenarios);

/** What the odd places of an army cost: wrong row, nobody in front. */
function oddPlaces(army: Stack[]): number {
  let cost = 0;
  for (const s of army) {
    if (isRanged(s.troop) === (s.row === "front")) cost += ODD_ROW;
    if (s.row === "back" && !army.some((o) => inFront(s, o))) cost += EXPOSED;
  }
  return cost;
}

/**
 * Lower is better: losses, defeats, missing power, odd placements, poor
 * matchups. The fight can only add to the rest: an army whose rest alone
 * reaches `limit` costs Infinity, without the slow simulation.
 */
function costOf(
  on: Search,
  army: Stack[],
  size: number,
  scenarios = SCENARIOS,
  limit = Infinity,
): number {
  const power = powerOf(army);
  if (!power) return Infinity;
  const rest =
    MISSHAPEN * misshape(army, power) +
    SHORT_PENALTY * Math.max(0, 1 - power / size) +
    oddPlaces(army) +
    FAVOURED * (meanMatchup(on.enemies, army) - meanMatchup(army, on.enemies));
  if (rest >= limit) return Infinity;
  const f = simulate(on, army, scenarios);
  return (
    lostPowerOf(army, f) / power +
    (1 - f.wins / f.scenarios) +
    f.enemyLeft +
    rest
  );
}

/** Where the search starts: the largest reserves, melee in front and ranged behind. */
function startingCells(on: Search, siegeColumn: number | null): Cell[] {
  const reserve = (t: Troop) => on.stock(t) * armyPower(t);
  return (["front", "back"] as const).flatMap((row) => {
    const fits = on.pool
      .filter((t) => isRanged(t) === (row === "back"))
      // || 0: two unlimited reserves differ by NaN
      .sort((a, b) => reserve(b) - reserve(a) || 0);
    const choice = fits.length ? fits : on.pool;
    return Array.from({ length: COLUMNS }, (_, column) => ({
      row,
      column,
      troop: choice[column % choice.length],
      weight: 1,
    })).filter((c) => row === "front" || c.column !== siegeColumn);
  });
}

/** One change to the cells, and the way back. */
interface Move {
  change: () => void;
  undo: () => void;
}

function* troopMoves(cell: Cell, pool: Troop[]): Generator<Move> {
  for (const troop of [...pool, null]) {
    const was = cell.troop;
    if (troop !== was)
      yield {
        change: () => (cell.troop = troop),
        undo: () => (cell.troop = was),
      };
  }
}

function* weightMoves(cell: Cell): Generator<Move> {
  for (const by of [1.6, 1 / 1.6]) {
    const was = cell.weight;
    if (was * by <= MAX_WEIGHT && was * by >= 1 / MAX_WEIGHT)
      yield {
        change: () => (cell.weight = was * by),
        undo: () => (cell.weight = was),
      };
  }
}

function* swapMoves(cell: Cell, cells: Cell[]): Generator<Move> {
  for (const other of cells) {
    const swap = () => {
      [cell.troop, other.troop] = [other.troop, cell.troop];
      [cell.weight, other.weight] = [other.weight, cell.weight];
    };
    if (other.troop !== cell.troop) yield { change: swap, undo: swap };
  }
}

/** Every move of every cell, each read from the cells as the last one left them. */
function* moves(cells: Cell[], pool: Troop[]): Generator<Move> {
  for (const cell of cells) {
    yield* troopMoves(cell, pool);
    yield* weightMoves(cell);
    yield* swapMoves(cell, cells);
  }
}

/** Changes one thing at a time while the army gets better at this size. */
function improve(on: Search, cells: Cell[], size: number, budget: number) {
  const judge = (limit: number) =>
    costOf(on, fill(cells, size, on.stock), size, SEARCH_SCENARIOS, limit);
  let cost = judge(Infinity);
  let tries = 1;
  let better = true;
  while (better) {
    better = false;
    for (const { change, undo } of moves(cells, on.pool)) {
      if (tries >= budget) return;
      change();
      tries++;
      const c = judge(cost);
      if (c < cost - 1e-6) {
        cost = c;
        better = true;
      } else undo();
    }
  }
}

/** The best army found, grown past `target` only while it does not win. */
function bestArmy(on: Search, cells: Cell[], target: number): Stack[] {
  let army: Stack[] = [];
  let bestCost = Infinity;
  for (const times of SIZES) {
    const size = target * times;
    improve(on, cells, size, times === 1 ? MAX_TRIES / 2 : MAX_TRIES / 10);
    const trial = fill(cells, size, on.stock);
    const cost = costOf(on, trial, target) + OVERSIZE_PENALTY * (times - 1);
    if (cost < bestCost) [army, bestCost] = [trial, cost];
    const f = simulate(on, trial);
    // won everywhere, or the reserve has no more to give
    if (f.wins === f.scenarios || powerOf(trial) < size) break;
  }
  return army;
}

/** Share of the Enemy Power shown that the recognised stacks do not explain. */
function unknownShare(seen: EnemyStack[], enemyPower: number): number {
  if (enemyPower <= 0) return 0;
  const known = seen.reduce((s, e) => s + stackPower(e), 0);
  return Math.round(Math.max(0, 1 - known / enemyPower) * 100) / 100;
}

export interface ArmyRequest {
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
}

export function suggestArmy(opts: ArmyRequest): Suggestion {
  const { available, advantages } = opts;
  const target = targetPower(opts.enemyPower, opts.requiredPower, opts.margin);
  const seen = opts.enemies.filter((e) => e.count > 0);
  const enemies = withStandIns(seen);
  const siegeColumn = opts.siege ? SIEGE_COLUMN : null;
  const stock = (t: Troop) =>
    available ? (available.get(t.id) ?? 0) : Infinity;
  const pool = opts.pool.filter((t) => stock(t) > 0);
  const on: Search = { enemies, advantages, pool, stock };
  const army =
    enemies.length && pool.length
      ? bestArmy(on, startingCells(on, siegeColumn), target)
      : [];

  const result = simulate(on, army);
  const shown = arrows(army, enemies);
  const picks = army.map((s, i) => ({
    ...s,
    edge: shown[i].level,
    reasons: shown[i].reasons,
    lost: Math.round(result.lost[i] * s.count),
  }));
  const row = (r: Row): Pick[] =>
    picks.filter((p) => p.row === r).sort((a, b) => a.column - b.column);
  return {
    targetPower: target,
    power: powerOf(army),
    lostPower: lostPowerOf(army, result),
    wins: result.wins,
    scenarios: result.scenarios,
    front: row("front"),
    back: row("back"),
    unknownShare: unknownShare(seen, opts.enemyPower),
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
