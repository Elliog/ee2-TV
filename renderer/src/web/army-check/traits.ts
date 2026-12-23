// Icons for what the game data says of a troop (type, damage, weaknesses,
// bonuses) and for the matchups behind a suggestion. Font Awesome glyphs, no
// game art.
import { damageElement, effectiveAgainst, type Reason } from "./matchup";
import type { Troop } from "./data";

export interface Chip {
  /** Font Awesome class */
  icon: string;
  /** colour class of the glyph */
  color: string;
  tone: "good" | "bad" | "plain";
  /** i18n key under army_check (trait.* or reason.*), with {v} */
  key: string;
  value?: string;
}

const ELEMENT: Record<string, [string, string]> = {
  Fire: ["fa-fire", "text-orange-400"],
  Cold: ["fa-snowflake", "text-sky-300"],
  Lightning: ["fa-bolt", "text-yellow-300"],
  Physical: ["fa-hand-back-fist", "text-gray-300"],
};

const TAG: Record<string, string> = {
  Human: "fa-user",
  Beast: "fa-paw",
  Undead: "fa-skull",
  Gargantuan: "fa-mountain",
  Lightweight: "fa-feather",
  Ranged: "fa-crosshairs",
  Melee: "fa-khanda",
};

const element = (el: string) =>
  ELEMENT[el] ?? ["fa-circle-question", "text-gray-300"];
const tag = (t: string): [string, string] => [
  TAG[t] ?? "fa-circle-question",
  "text-gray-200",
];

function chip(
  [icon, color]: [string, string],
  tone: Chip["tone"],
  key: string,
  value?: string,
): Chip {
  return value === undefined
    ? { icon, color, tone, key }
    : { icon, color, tone, key, value };
}

/** Type, damage, then weaknesses, resistances and bonuses, from the troop data. */
export function troopChips(troop: Troop): Chip[] {
  const out = troop.tags.map((t) => chip(tag(t), "plain", "trait.tag", t));
  const dmg = damageElement(troop);
  out.push(chip(element(dmg), "plain", "trait.damage", dmg));
  for (const r of troop.resistances) {
    const m = /^(\w+?)(Vulnerable|Resistant)$/.exec(r);
    if (m)
      out.push(
        chip(
          element(m[1]),
          m[2] === "Vulnerable" ? "bad" : "good",
          m[2] === "Vulnerable" ? "trait.weak" : "trait.resist",
          m[1],
        ),
      );
  }
  for (const t of effectiveAgainst(troop))
    out.push(chip(tag(t), "good", "trait.effective", t));
  if (troop.properties.some((p) => p.id === "BlocksRanged"))
    out.push(
      chip(
        ["fa-shield-halved", "text-gray-200"],
        "good",
        "trait.blocks_ranged",
      ),
    );
  if (troop.properties.some((p) => p.id === "TargetsBackLine"))
    out.push(
      chip(["fa-angles-up", "text-gray-200"], "good", "trait.back_line"),
    );
  return out;
}

const NEGATIVE = new Set(["resisted", "countered", "blocked", "tough"]);

/** element or tag of a reason value, else the reason's own glyph */
function glyph(r: Reason): [string, string] {
  const v = r.value ?? "";
  if (ELEMENT[v]) return element(v);
  if (TAG[v]) return tag(v);
  const own: Record<string, string> = {
    back_line: "fa-angles-up",
    corpses: "fa-burst",
    advantage: "fa-arrow-up",
    countered: "fa-arrow-down",
    blocked: "fa-shield-halved",
    blocks_ranged: "fa-shield-halved",
    protected: "fa-shield-halved",
    tough: "fa-shield",
    boosted: "fa-users",
  };
  return [own[v] ?? own[r.code] ?? "fa-circle-question", "text-gray-200"];
}

/** A suggestion's matchups: green for an edge, red for a drawback. */
export function reasonChips(reasons: Reason[]): Chip[] {
  return reasons.map((r) =>
    chip(
      glyph(r),
      NEGATIVE.has(r.code) ? "bad" : "good",
      `reason.${r.code}`,
      r.value,
    ),
  );
}
