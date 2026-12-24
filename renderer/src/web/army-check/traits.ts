// Icons for what the game data says of a troop (type, damage, weaknesses,
// bonuses) and for the matchups behind a suggestion. Font Awesome glyphs, no
// game art.
import {
  damageElement,
  effectiveAgainst,
  hasProp,
  type Reason,
} from "./matchup";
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

/** "FireVulnerable" -> the weakness to Fire; nothing for any other name. */
function resistanceChips(resistance: string): Chip[] {
  const m = /^(\w+?)(Vulnerable|Resistant)$/.exec(resistance);
  if (!m) return [];
  return m[2] === "Vulnerable"
    ? [chip(element(m[1]), "bad", "trait.weak", m[1])]
    : [chip(element(m[1]), "good", "trait.resist", m[1])];
}

/** property -> its glyph and i18n key */
const PROPERTY: Array<[id: string, icon: string, key: string]> = [
  ["BlocksRanged", "fa-shield-halved", "trait.blocks_ranged"],
  ["TargetsBackLine", "fa-angles-up", "trait.back_line"],
];

/** Type, damage, then weaknesses, resistances and bonuses, from the troop data. */
export function troopChips(troop: Troop): Chip[] {
  const dmg = damageElement(troop);
  return [
    ...troop.tags.map((t) => chip(tag(t), "plain", "trait.tag", t)),
    chip(element(dmg), "plain", "trait.damage", dmg),
    ...troop.resistances.flatMap(resistanceChips),
    ...effectiveAgainst(troop).map((t) =>
      chip(tag(t), "good", "trait.effective", t),
    ),
    ...PROPERTY.filter(([id]) => hasProp(troop, id)).map(([, icon, key]) =>
      chip([icon, "text-gray-200"], "good", key),
    ),
  ];
}

const NEGATIVE = new Set(["resisted", "countered", "blocked", "tough"]);

/** glyph of the reasons that are not about an element or a tag */
const REASON: Record<string, string> = {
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

/** element or tag of a reason value, else the reason's own glyph */
function glyph({ code, value = "" }: Reason): [string, string] {
  if (ELEMENT[value]) return element(value);
  if (TAG[value]) return tag(value);
  return [
    REASON[value] ?? REASON[code] ?? "fa-circle-question",
    "text-gray-200",
  ];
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
