// Army suggestion for one Conquerors battle. A heuristic, not a battle
// simulation: it scores troops on the matchups the game data states (tags,
// "Effective against", damage element vs resistances, blocking ranged
// attacks) and sizes the army from the enemy power.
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
  score: number;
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
}

const ELEMENTS = ["Fire", "Cold", "Lightning"] as const;
const PICKS_PER_ROW = 4;
const FRONT_SHARE = 0.55;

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

function isFrontline(troop: Troop): boolean {
  return troop.tags.includes("Melee") || !troop.tags.includes("Ranged");
}

export function targetPower(
  enemyPower: number,
  requiredPower: number | null,
  margin: number,
): number {
  return Math.ceil(Math.max(requiredPower ?? 0, enemyPower * margin));
}

export function scoreTroop(
  troop: Troop,
  enemies: EnemyStack[],
): { score: number; reasons: Reason[] } {
  const known = enemies.filter((e) => e.troop !== null && e.count > 0);
  const total = known.reduce((s, e) => s + e.count * armyPower(e.troop!), 0);
  if (total <= 0) return { score: 0, reasons: [] };

  const reasons = new Map<string, Reason & { weight: number }>();
  let score = 0;
  const add = (code: string, value: string | undefined, weight: number) => {
    score += weight;
    const key = `${code}:${value ?? ""}`;
    const r = reasons.get(key);
    if (r) r.weight += weight;
    else reasons.set(key, { code, value, weight });
  };

  const element = damageElement(troop);
  const myEffective = effectiveAgainst(troop);
  let backShare = 0;

  for (const e of known) {
    const enemy = e.troop!;
    const w = (e.count * armyPower(enemy)) / total;
    if (e.row === "back") backShare += w;

    for (const tag of myEffective) {
      if (enemy.tags.includes(tag)) add("effective", tag, w);
    }
    if (enemy.resistances.includes(`${element}Vulnerable`))
      add("vulnerable", element, w);
    if (enemy.resistances.includes(`${element}Resistant`))
      add("resisted", element, -0.5 * w);
    if (hasProp(troop, "BlocksRanged") && enemy.tags.includes("Ranged")) {
      add("blocks_ranged", undefined, 0.5 * w);
    }
    for (const tag of effectiveAgainst(enemy)) {
      if (troop.tags.includes(tag)) add("countered", tag, -w);
    }
    if (troop.tags.includes("Ranged") && hasProp(enemy, "BlocksRanged")) {
      add("blocked", undefined, -0.5 * w);
    }
  }
  if (hasProp(troop, "TargetsBackLine") && backShare > 0.4) {
    add("back_line", undefined, 0.5 * backShare);
  }

  const list = [...reasons.values()]
    .filter((r) => Math.abs(r.weight) >= 0.05)
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
    .map(({ code, value }) =>
      value === undefined ? { code } : { code, value },
    );
  return { score: Math.round(score * 100) / 100, reasons: list };
}

/** A troop the reserve holds less than this share of a slot's power of would waste the slot. */
const MIN_SLOT_SHARE = 0.5;

type Left = (t: Troop) => number;

function pickRow(
  candidates: Troop[],
  enemies: EnemyStack[],
  power: number,
  left: Left,
  slots: number,
): Pick[] {
  const capacity = (t: Troop) => left(t) * armyPower(t);
  const slot = power / slots;
  const scored = candidates
    .filter((t) => left(t) > 0)
    .map((troop) => ({ troop, ...scoreTroop(troop, enemies) }))
    .sort(
      (a, b) =>
        Number(capacity(b.troop) >= slot * MIN_SLOT_SHARE) -
          Number(capacity(a.troop) >= slot * MIN_SLOT_SHARE) ||
        b.score - a.score ||
        Math.min(capacity(b.troop), slot) - Math.min(capacity(a.troop), slot) ||
        armyPower(b.troop) - armyPower(a.troop),
    )
    .slice(0, slots);
  if (!scored.length) return [];

  // Better matchups get a larger share of the row's power, within what is available.
  const weights = scored.map((s) => Math.max(s.score, 0) + 0.25);
  const sum = weights.reduce((a, b) => a + b, 0);
  return scored.map((s, i) => ({
    troop: s.troop,
    score: s.score,
    reasons: s.reasons,
    count: Math.min(
      left(s.troop),
      Math.max(1, Math.ceil((power * weights[i]) / sum / armyPower(s.troop))),
    ),
  }));
}

const powerOf = (picks: Pick[]) =>
  picks.reduce((a, p) => a + p.count * armyPower(p.troop), 0);

/** Adds what is missing to the picks, best first, within what is available; returns what is still missing. */
function topUp(picks: Pick[], missing: number, left: Left): number {
  for (const p of picks) {
    if (missing <= 0) break;
    const add = Math.min(
      left(p.troop) - p.count,
      Math.ceil(missing / armyPower(p.troop)),
    );
    p.count += add;
    missing -= add * armyPower(p.troop);
  }
  return missing;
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
  /** row II slots left to troops (a required siege weapon takes one) */
  backSlots?: number;
}): Suggestion {
  const target = targetPower(opts.enemyPower, opts.requiredPower, opts.margin);
  const all = opts.enemies.filter((e) => e.count > 0);
  const known = all.filter((e) => e.troop !== null);
  const knownPower = known.reduce(
    (s, e) => s + e.count * armyPower(e.troop!),
    0,
  );
  const unknownShare =
    opts.enemyPower > 0 ? Math.max(0, 1 - knownPower / opts.enemyPower) : 0;

  const front = opts.pool.filter(isFrontline);
  const back = opts.pool.filter((t) => !isFrontline(t));
  const available = opts.available ?? null;
  const left: Left = (t) => available?.get(t.id) ?? Infinity;
  const frontPicks = pickRow(
    front,
    all,
    target * (back.length ? FRONT_SHARE : 1),
    left,
    PICKS_PER_ROW,
  );
  const backPicks = pickRow(
    back,
    all,
    target * (front.length ? 1 - FRONT_SHARE : 1),
    left,
    opts.backSlots ?? PICKS_PER_ROW,
  );
  // A row its reserve cannot fill hands the rest to the other one.
  topUp(
    backPicks,
    topUp(frontPicks, target - powerOf(frontPicks) - powerOf(backPicks), left),
    left,
  );
  return {
    targetPower: target,
    power: powerOf(frontPicks) + powerOf(backPicks),
    front: frontPicks,
    back: backPicks,
    unknownShare: Math.round(Math.min(1, unknownShare) * 100) / 100,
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
