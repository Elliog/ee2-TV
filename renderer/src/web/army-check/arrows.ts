// The arrows the game draws on the battlefield, up to two per stack. Rule read
// from ten filmed placements, both armies (2026-12): it accounts for every
// arrow seen. They compare a stack with its whole column, not only with the
// enemy of its own row, and say nothing of the bonuses its own attacks get.
import type { Troop } from "./data";
import { adjacent, inFront, type Placed } from "./battle";
import { damageFactor, hasProp, type Reason } from "./matchup";

export interface Arrow {
  /** -2..2: arrows down or up */
  level: number;
  /** the part that comes from the enemy column, buffs left out */
  matchup: number;
  /** what the arrows count, then what the stack's own attacks gain */
  reasons: Reason[];
}

const BUFFS_ADJACENT = [
  "BuffAlliedLife",
  "EmpowersMeleeWithFire",
  "EmpowersWithLightning",
];
const BAD = new Set(["vulnerable", "effective"]);
const GOOD = new Set(["resisted", "tough"]);

/**
 * Buffs from its own army: one per giver, but Inspired once, by itself too. The
 * arrows give it to the giver's column only, though the game's text and the
 * filmed fights have it reach along the row as well.
 */
function buffs(own: Placed[], s: Placed): number {
  const givers = own.filter(
    (o) =>
      (adjacent(o, s) && BUFFS_ADJACENT.some((id) => hasProp(o.troop, id))) ||
      (inFront(o, s) && hasProp(o.troop, "BuffsAllies")),
  );
  const inspired = own.some(
    (o) => o.column === s.column && hasProp(o.troop, "MotivatingPercent"),
  );
  return givers.length + (inspired ? 1 : 0);
}

/** Reasons by kind: two enemies hitting the same weakness count once. */
function gather(pairs: Array<[Troop, Troop]>): Map<string, Reason> {
  const out = new Map<string, Reason>();
  for (const [att, def] of pairs)
    for (const r of damageFactor(att, def).reasons)
      out.set(`${r.code}${r.value ?? ""}`, r);
  return out;
}

export function arrows(own: Placed[], foes: Placed[]): Arrow[] {
  return own.map((s) => {
    const column = foes.filter((f) => f.column === s.column);
    const gained = [...gather(column.map((f) => [s.troop, f.troop])).values()];
    const boosts = buffs(own, s);
    const counted: Reason[] = gained.filter((r) => r.code === "blocked");
    let matchup = -counted.length;
    if (boosts) counted.push({ code: "boosted" });
    for (const r of gather(column.map((f) => [f.troop, s.troop])).values()) {
      const value = r.value ?? r.code;
      if (BAD.has(r.code)) {
        matchup--;
        counted.push({ code: "countered", value });
      } else if (GOOD.has(r.code)) {
        matchup++;
        counted.push({ code: "protected", value });
      }
    }
    return {
      level: Math.max(-2, Math.min(2, matchup + boosts)),
      matchup,
      reasons: [...counted, ...gained.filter((r) => BAD.has(r.code))],
    };
  });
}
