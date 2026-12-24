// A Conquerors battle on the whole grid. The game runs it as a real-time fight
// between monsters and publishes no formula, so what its files do not say
// (pace of the lines, how many melee troops reach the enemy, who shoots whom)
// is a set of Rules; several of them give a range of outcomes rather than one
// falsely precise number.
// Each stack is a pool of life. Every turn the living troops of a stack deal
// their damage to the enemies they can reach, nearest first. Melee waits for
// the lines to meet, cannot reach row II while row I stands in that column, and
// mostly waits behind its own row I. Ranged shoots from the first turn.
// The idea of several rule sets, and which unknowns to vary, comes from
// Affixsmith (github.com/ThirstyFishX/affixsmith, MIT); the code is ours.
// Armour comes from the monster each troop fights as: the game never shows it.
// So do the small monsters some troops bring (Wardrum Kin above all).
// Not modelled: healing (too weak to show in a filmed test), evasion, block, the player's own fighting, Unholy Magic immunity.
import { rankFactor, type Troop } from "./data";
import {
  damageElement,
  damageFactor,
  hasProp,
  strongOf,
  type Advantage,
  type Row,
} from "./matchup";

/** What the game does not tell, one hypothesis. */
export interface Rules {
  /** turns before the melee lines meet; a thrown weapon needs half of it */
  approach: number;
  /** melee monsters of one stack that can strike at once: the front is narrow */
  width: number;
  /** share of a row II melee stack that strikes past a living ally in front */
  behind: number;
  /** how fast attention drops with distance, per column */
  focus: number;
  /** the same for row II behind row I */
  depth: number;
  /** share of its attacks a troop loses when dazed by as many troops */
  daze: number;
  /** pace of ranged attacks, against melee's */
  shoot: number;
  /** enemies a Gargantuan hits at once */
  sweep: number;
  /** the `behind` share of a row II melee stack can also be struck */
  exposed: boolean;
}

export interface Slot {
  row: Row;
  column: number;
}
export interface Placed extends Slot {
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

/**
 * Twelve hypotheses, each the best of its own search against what was read in
 * game (2026-12): seven filmed fights, four older battles and four small tests
 * of one mission. All twelve call the eleven battles right, and searches run
 * without Frenzied Village or without Coastal Warcamp still called the one left
 * out. Losses are far less sure: Menacing Ritual Site left 35% of the army
 * where they leave about 80%.
 * The fights do not settle whether row II melee is exposed when it strikes:
 * half say yes.
 */
export const SCENARIOS: Rules[] = [
  [9.9, 19, 0.39, 3.3, 5, 0.029, 1, 2.1, 0],
  [12, 11, 0.17, 3, 4.5, 0.015, 0.75, 2, 0],
  [12, 9, 0.19, 3.6, 5, 0.024, 0.65, 2, 0],
  [12, 21, 0.45, 4, 0.019, 0.0013, 1, 1.5, 0],
  [12, 15, 0.24, 2, 3.9, 0.013, 0.87, 2.1, 0],
  [12, 8.8, 0.12, 3.3, 4.6, 0.0028, 0.66, 1.8, 0],
  [9.5, 8, 0.3, 2.9, 4.3, 0.011, 0.72, 1.4, 1],
  [7.4, 12, 0.054, 3.7, 5, 0.0026, 0.89, 1.9, 1],
  [12, 8.6, 0.67, 2.5, 3.8, 0.0054, 0.66, 1.1, 1],
  [11, 8, 0.15, 3.2, 5, 0.0053, 0.69, 1.6, 1],
  [2, 11, 0.13, 3.5, 4.8, 0.0018, 0.94, 1.6, 1],
  [12, 8, 0.33, 4, 4, 0.011, 0.74, 1.4, 1],
].map(
  ([approach, width, behind, focus, depth, daze, shoot, sweep, exposed]) => ({
    approach,
    width,
    behind,
    focus,
    depth,
    daze,
    shoot,
    sweep,
    exposed: exposed === 1,
  }),
);

const same = (a: Slot, b: Slot) => a.row === b.row && a.column === b.column;
/** directly in front of, behind, left or right of */
export const adjacent = (a: Slot, b: Slot) =>
  a.row === b.row ? Math.abs(a.column - b.column) === 1 : a.column === b.column;
/** anywhere in a straight line in those four directions */
const aligned = (a: Slot, b: Slot) =>
  !same(a, b) && (a.row === b.row || a.column === b.column);
/** `taker` is the ally in front of `giver` */
export const inFront = (giver: Slot, taker: Slot) =>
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
    // "Hits Twice" is already in the troop's damage (Feral Kin, measured in game)
    let damage = 1;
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

// --- The fight ----------------------------------------------------------------

export interface Stack extends Placed {
  count: number;
}

export interface Outcome {
  /** the player's army is the one left standing */
  won: boolean;
  /** share of each player stack lost, 0..1 */
  lost: number[];
  /** share of the enemy's life still standing, 0..1 */
  enemyLeft: number;
}

const TURNS = 400;
/**
 * monsters shown per cell at most (counted in game). Past it each melee monster
 * stands for several troops, but a ranged stack shoots no more: 435 Ancestral
 * Channelers in one cell fell to an army they outpowered (filmed, 2026-12).
 */
const SHOWN = 65;
/** a Gargantuan takes the room of this many troops */
const GARGANTUAN_ROOM = 2.5;
const MAX_DAZE = 0.85;

/** most of a physical hit armour can take */
const MAX_ARMOUR = 0.75;

/** Share of a hit of `element` that gets through the troop's armour. */
const throughArmour = (t: Troop, element: string) =>
  element === "Physical" ? 1 - Math.min(MAX_ARMOUR, (t.armour ?? 0) / 100) : 1;

/** Life or damage of one troop, its rank and the small monsters it brings included. */
export const fightingStat = (t: Troop, stat: "life" | "damage") =>
  (t[stat] ?? 0) * rankFactor(t) +
  (t.escort ? t.escort.count * t.escort[stat] : 0);

const isGargantuan = (t: Troop) => t.tags.includes("Gargantuan");

export interface Fighter extends Stack {
  ranged: boolean;
  thrown: boolean;
  room: number;
  maxLife: number;
  life: number;
  /** damage per turn of one troop on each enemy stack */
  hits: number[];
  /** share of the attacks on each enemy stack; redone when a stack falls */
  aim: number[];
}

/** A fight ready to run under any rules: matchups and buffs do not depend on them. */
export function prepareBattle(opts: {
  army: Stack[];
  enemies: Stack[];
  advantages?: Advantage[];
}): [Fighter[], Fighter[]] {
  const strong = strongOf(opts.advantages ?? []);
  const sides = [opts.army, opts.enemies].map((stacks, player) => ({
    stacks,
    mods: gridMods(stacks, player === 0),
  }));
  const build = (own: (typeof sides)[0], foe: (typeof sides)[0]): Fighter[] =>
    own.stacks.map((s, i) => {
      const mods = own.mods[i];
      const siphoned = foe.stacks.some(
        (f) => f.column === s.column && hasProp(f.troop, "SiphoningShot"),
      );
      const maxLife =
        s.count *
        fightingStat(s.troop, "life") *
        mods.life *
        (siphoned ? 0.5 : 1);
      const shieldless = own.stacks
        .filter((o) => o.row === "front" && hasProp(o.troop, "ArmourBreaking"))
        .map((o) => o.column);
      return {
        ...s,
        ranged: s.troop.tags.includes("Ranged"),
        thrown: hasProp(s.troop, "ThrownWeapon"),
        room: isGargantuan(s.troop) ? GARGANTUAN_ROOM : 1,
        maxLife,
        life: maxLife,
        hits: foe.stacks.map(
          (f, j) =>
            fightingStat(s.troop, "damage") *
            mods.damage *
            throughArmour(f.troop, mods.element) *
            damageFactor(
              s.troop,
              f.troop,
              strong,
              foe.mods[j].intangible,
              mods.element,
              f.row === "front" && shieldless.includes(f.column),
            ).factor,
        ),
        aim: [],
      };
    });
  return [build(sides[0], sides[1]), build(sides[1], sides[0])];
}

const alive = (f: Fighter) => f.life > 0;

/** troops of the stack still fighting */
const standing = (f: Fighter) => (f.count * f.life) / f.maxLife;

/** Splits the attacks of `own` over the enemies it can reach, nearest first. */
function takeAim(own: Fighter[], foes: Fighter[], rules: Rules) {
  const covered = (f: Fighter) => foes.some((o) => alive(o) && inFront(f, o));
  for (const s of own) {
    if (!alive(s)) continue;
    const farFirst = hasProp(s.troop, "TargetsBackLine");
    let total = 0;
    s.aim = foes.map((f) => {
      if (!alive(f)) return 0;
      const reach = rules.exposed && !f.ranged && covered(f) ? rules.behind : 0;
      if (!s.ranged && !farFirst && covered(f) && !reach) return 0;
      const far = f.row === (farFirst ? "front" : "back");
      const w =
        Math.exp(-rules.focus * Math.abs(f.column - s.column)) *
        (far ? reach + (1 - reach) * Math.exp(-rules.depth) : 1);
      total += w;
      return w;
    });
    if (total > 0) s.aim = s.aim.map((w) => w / total);
  }
}

/** Share of its attacks `s` keeps under the enemy's dazes. */
function awake(s: Fighter, foes: Fighter[], rules: Rules): number {
  if (hasProp(s.troop, "Unstoppable")) return 1;
  let dazers = 0;
  for (const f of foes) {
    if (!alive(f)) continue;
    const reached = s.ranged
      ? hasProp(f.troop, "DazeRanged")
      : hasProp(f.troop, "DazesFrontline") &&
        Math.abs(f.column - s.column) <= 1;
    if (reached) dazers += standing(f);
  }
  const own = standing(s);
  return 1 - Math.min(MAX_DAZE, (rules.daze * dazers) / own);
}

/** Damage `own` deals this turn, added to `taken` per enemy stack. */
function strike(
  own: Fighter[],
  foes: Fighter[],
  turn: number,
  rules: Rules,
  taken: number[],
) {
  for (const s of own) {
    if (!alive(s)) continue;
    let troops = standing(s);
    if (s.ranged) troops = Math.min(troops, SHOWN) * rules.shoot;
    else {
      if (turn < rules.approach * (s.thrown ? 0.5 : 1)) continue;
      const each = Math.max(1, (s.count * s.room) / SHOWN);
      troops = Math.min(troops, (rules.width / s.room) * each);
      if (!s.thrown && own.some((o) => alive(o) && inFront(s, o)))
        troops *= rules.behind;
    }
    troops *= awake(s, foes, rules);
    if (isGargantuan(s.troop)) troops *= rules.sweep;
    for (let j = 0; j < foes.length; j++)
      if (s.aim[j]) taken[j] += troops * s.aim[j] * s.hits[j];
  }
}

export function fight(
  [army, enemies]: [Fighter[], Fighter[]],
  rules: Rules,
): Outcome {
  const ours = army.map((f) => ({ ...f }));
  const theirs = enemies.map((f) => ({ ...f }));
  let fallen = true;
  for (let turn = 0; turn < TURNS; turn++) {
    if (!ours.some(alive) || !theirs.some(alive)) break;
    if (fallen) {
      takeAim(ours, theirs, rules);
      takeAim(theirs, ours, rules);
      fallen = false;
    }
    const onUs = ours.map(() => 0);
    const onThem = theirs.map(() => 0);
    strike(ours, theirs, turn, rules, onThem);
    strike(theirs, ours, turn, rules, onUs);
    for (const [side, taken] of [
      [ours, onUs],
      [theirs, onThem],
    ] as const)
      side.forEach((f, i) => {
        if (!alive(f)) return;
        f.life = Math.max(0, f.life - taken[i]);
        if (!alive(f)) fallen = true;
      });
  }
  const sum = (l: Fighter[], k: "life" | "maxLife") =>
    l.reduce((s, f) => s + f[k], 0);
  return {
    won: ours.some(alive) && !theirs.some(alive),
    lost: ours.map((f) => (f.maxLife > 0 ? 1 - f.life / f.maxLife : 1)),
    enemyLeft: sum(theirs, "life") / (sum(theirs, "maxLife") || 1),
  };
}

export interface Forecast {
  /** scenarios the army wins, out of `scenarios` */
  wins: number;
  scenarios: number;
  /** mean share of each player stack lost, a defeat counting as all of it */
  lost: number[];
  /** mean share of the enemy's life still standing */
  enemyLeft: number;
}

/** The battle under several scenarios. */
export function forecast(
  opts: Parameters<typeof prepareBattle>[0],
  scenarios = SCENARIOS,
): Forecast {
  const sides = prepareBattle(opts);
  const n = scenarios.length;
  const out: Forecast = {
    wins: 0,
    scenarios: n,
    lost: opts.army.map(() => 0),
    enemyLeft: 0,
  };
  for (const rules of scenarios) {
    const { won, lost, enemyLeft } = fight(sides, rules);
    if (won) out.wins++;
    lost.forEach((l, i) => (out.lost[i] += (won ? l : 1) / n));
    out.enemyLeft += enemyLeft / n;
  }
  return out;
}
