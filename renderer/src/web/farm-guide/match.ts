import {
  MODS,
  WAYSTONE_PROPS,
  type Minimums,
  type Mod,
  type Profile,
  type TabletSlot,
  type WaystoneProp,
} from "./profiles";

/** The game refuses longer searches. */
export const MAX_SEARCH = 250;

/** Regex for the whole numbers from `min` up. */
export function atLeast(min: number): string {
  const s = String(Math.max(0, Math.floor(min)));
  const alts: string[] = [];
  for (let i = s.length - 1; i >= 0; i--) {
    const from = Number(s[i]) + (i === s.length - 1 ? 0 : 1);
    if (from > 9) continue;
    const digit = from === 0 ? "\\d" : from === 9 ? "9" : `[${from}-9]`;
    alts.push(s.slice(0, i) + digit + "\\d".repeat(s.length - 1 - i));
  }
  // The game has no use for more than one extra digit.
  alts.push("\\d".repeat(s.length + 1));
  return `(${alts.join("|")})`;
}

const quote = (s: string) => `"${s}"`;
const anyOf = (mods: Mod[]) => mods.map((m) => MODS[m]).join("|");
const minimums = (min: Minimums) =>
  (Object.entries(min) as Array<[WaystoneProp, number]>).filter(
    ([, v]) => v > 0,
  );

export function waystoneSearch(profile: Profile, min: Minimums): string {
  return [
    `waystone \\(tier ${atLeast(profile.waystone.tier)}\\)`,
    ...minimums(min).map(
      ([prop, v]) => `${WAYSTONE_PROPS[prop].toLowerCase()}: \\+${atLeast(v)}%`,
    ),
  ]
    .map(quote)
    .join(" ");
}

/** `best` also asks for one of the bonus modifiers. */
export function tabletSearch(slot: TabletSlot, best: boolean): string {
  const groups = [...(slot.must ?? [])];
  if (slot.good && (best || !groups.length)) groups.push(slot.good);
  return [slot.name.toLowerCase(), ...groups.map(anyOf)].map(quote).join(" ");
}

/** The modifiers a slot needs, in the words of the game. */
export const neededMods = (slot: TabletSlot): string =>
  (slot.must ?? [])
    .map((group) => group.map((m) => MODS[m].replace("$", "")).join(" / "))
    .join(" + ");

/** A slot has two searches only when it has both needs and bonuses. */
export const hasBest = (slot: TabletSlot) => Boolean(slot.must && slot.good);

export type Grade = "best" | "ok";

/** The item text without the roll ranges of the detailed copy. */
function itemLines(text: string): string[] {
  return text.split(/\r?\n/).map((l) =>
    l
      .replace(/(\d)\([^)]*\)/g, "$1")
      .replace(/ — .*$/, "")
      .trim(),
  );
}

function matches(lines: string[], search: string): boolean {
  return [...search.matchAll(/"([^"]*)"/g)].every(([, re]) => {
    const regex = new RegExp(re, "i");
    return lines.some((l) => regex.test(l));
  });
}

export type ItemKind = "waystone" | "tablet";

export function itemKind(text: string): ItemKind | null {
  if (/^.*Waystone \(Tier \d+\)/m.test(text)) return "waystone";
  return /^Item Class: Tablets?\s*$/m.test(text) ||
    /^.*\b(Abyss|Breach|Delirium|Expedition|Irradiated|Overseer|Ritual|Temple) Tablet\b/m.test(
      text,
    )
    ? "tablet"
    : null;
}

/** How well an item copied from the game suits a profile. */
export function gradeItem(
  profile: Profile,
  min: Minimums,
  text: string,
): Grade | null {
  const lines = itemLines(text);
  if (itemKind(text) === "waystone") {
    return matches(lines, waystoneSearch(profile, min))
      ? minimums(min).length
        ? "best"
        : "ok"
      : null;
  }
  const isUnique = /^Rarity: Unique\s*$/m.test(text);
  let grade: Grade | null = null;
  for (const slot of profile.tablets) {
    if (
      Boolean(slot.unique) !== isUnique ||
      !matches(lines, tabletSearch(slot, false))
    )
      continue;
    if (!hasBest(slot) || matches(lines, tabletSearch(slot, true)))
      return "best";
    grade = "ok";
  }
  return grade;
}
