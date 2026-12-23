import { shallowRef } from "vue";
import { ItemRarity, type ParsedItem } from "@/parser";
import { FilterTag, type StatFilter } from "./interfaces";

/** A unique's modifier worth looking at, see the source in unique-rolls.json. */
export interface ValuedRoll {
  ref: string;
  /** Drives the price; the others are only sought after. */
  key?: true;
  good?: number;
  great?: number;
  why: string;
}
export type ValuedRolls = Record<string, ValuedRoll[]>;

const valued = shallowRef<ValuedRolls>({});
let loading: Promise<void> | undefined;

export function useValuedRolls() {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/unique-rolls.json`)
    .then(async (r) => {
      valued.value = (await r.json()).uniques;
    })
    .catch(() => {
      // Without it, only the position in the range is shown.
      loading = undefined;
    });
  return valued;
}

export interface RollQuality {
  /** 0 to 100, from the worst roll to the best. */
  percent: number;
  level: "great" | "good" | "plain";
  valued?: ValuedRoll;
}

// Rolled modifiers of the unique itself, alone or summed in a pseudo.
const ROLLED_TAGS = [
  FilterTag.Explicit,
  FilterTag.Variant,
  FilterTag.Mutated,
  FilterTag.Pseudo,
];

function findValued(rolls: ValuedRoll[] | undefined, filter: StatFilter) {
  if (filter.tag !== FilterTag.Pseudo) {
    return rolls?.find((r) => r.ref === filter.statRef);
  }
  const summed = filter.sources.flatMap((s) =>
    s.modifier.stats.map((calc) => calc.stat.ref),
  );
  const entry = rolls?.find((r) => summed.includes(r.ref));
  // Thresholds are for the modifier, not for the sum.
  return entry && { ...entry, good: undefined, great: undefined };
}

export function rollQuality(
  rolls: ValuedRolls,
  item: ParsedItem,
  filter: StatFilter,
): RollQuality | null {
  const roll = filter.roll;
  if (
    item.rarity !== ItemRarity.Unique ||
    !ROLLED_TAGS.includes(filter.tag) ||
    roll?.goodness === undefined ||
    !roll.bounds ||
    roll.bounds.min === roll.bounds.max
  ) {
    return null;
  }
  const known = rolls[item.info.refName];
  const entry = findValued(known, filter);
  const goodness = Math.min(1, Math.max(0, roll.goodness));
  const base = { percent: Math.round(goodness * 100), valued: entry };
  // On a researched unique, the other modifiers are not worth a highlight.
  if (known && !entry) return { ...base, level: "plain" };

  const { min, max } = roll.bounds;
  const inRange = (v: number | undefined): v is number =>
    v !== undefined && v >= Math.min(min, max) && v <= Math.max(min, max);
  // Thresholds were set before 1.0: ignored when the range has moved since.
  if (entry && inRange(entry.good) && inRange(entry.great)) {
    const higher = entry.great >= entry.good;
    const reaches = (mark: number) =>
      higher ? roll.value >= mark : roll.value <= mark;
    if (reaches(entry.great)) return { ...base, level: "great" };
    return { ...base, level: reaches(entry.good) ? "good" : "plain" };
  }
  return {
    ...base,
    level: goodness >= 0.9 ? "great" : goodness >= 0.7 ? "good" : "plain",
  };
}

/** Average quality of all rolls, and of the valued ones alone. */
export function itemQuality(
  rolls: ValuedRolls,
  item: ParsedItem,
  filters: StatFilter[],
): { all: number; valued: number | null } | null {
  const list = filters
    .map((f) => rollQuality(rolls, item, f))
    .filter((q) => q !== null);
  if (!list.length) return null;
  const mean = (qs: RollQuality[]) =>
    Math.round(qs.reduce((sum, q) => sum + q.percent, 0) / qs.length);
  const valuedOnly = list.filter((q) => q.valued);
  return {
    all: mean(list),
    valued: valuedOnly.length ? mean(valuedOnly) : null,
  };
}
