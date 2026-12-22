// One troop against another: element, "Effective against", blocked ranged
// attacks, Intangible / Sturdy, corpse explosion, the game's advantage pairs.
import { armyPower, type Troop } from "./data";

export type Row = "front" | "back";

/**
 * The two armies meet face to face: column 1 of one grid fights column 4 of
 * the other (seen on the field in two battles, 2026-12).
 */
export const opposite = (column: number) => 3 - column;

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

/** "strong deals more damage to weak" pairs of the game (ConquerorsTroopAdvantages), Regular ids */
export interface Advantage {
  strong: string;
  weak: string;
}

const ELEMENTS = ["Fire", "Cold", "Lightning"] as const;

export function damageElement(troop: Troop): string {
  for (const el of ELEMENTS) {
    if (troop.properties.some((p) => p.id === `Damage${el}`)) return el;
  }
  return "Physical";
}

export function hasProp(troop: Troop, id: string): boolean {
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

/** Ranks share their Regular troop's matchups. */
const regularId = (troop: Troop) =>
  troop.rank === "Regular" ? troop.id : troop.id.slice(0, -troop.rank.length);

export type Strong = (a: Troop, b: Troop) => boolean;

/**
 * Damage multiplier of `att` on `def`, with what makes it. `intangible`: an
 * ally made `def` Intangible; `element`: what `att` deals, an ally's
 * empowerment included; `shieldless`: an enemy that Breaks Shields faces `def`.
 */
export function damageFactor(
  att: Troop,
  def: Troop,
  strong: Strong = () => false,
  intangible = false,
  element = damageElement(att),
  shieldless = false,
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
  if (
    !shieldless &&
    att.tags.includes("Ranged") &&
    hasProp(def, "BlocksRanged")
  ) {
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

export function strongOf(advantages: Advantage[]): Strong {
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
