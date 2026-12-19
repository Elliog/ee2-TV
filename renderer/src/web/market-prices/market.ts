// Pure helpers for the Market prices widget, kept out of the .vue file so they
// can be unit-tested without mounting anything.
import type { FlatPriceEntry } from "@/web/background/Prices";

/** poe.ninja overview type -> label shown in the category picker. Types the
 * feed adds later still appear, under their raw name. */
export const CATEGORY_LABELS: Record<string, string> = {
  Currency: "Currency",
  Runes: "Runes",
  Essences: "Essences",
  Ritual: "Omens",
  Fragments: "Fragments",
  Abyss: "Abyss",
  Breach: "Breach",
  Delirium: "Delirium",
  Expedition: "Expedition",
  Verisium: "Verisium",
  Forgemarks: "Forgemarks",
  Ultimatum: "Soul Cores",
  Idols: "Idols",
  UncutGems: "Uncut Gems",
  LineageSupportGems: "Lineage Supports",
  PrecursorTablets: "Tablets",
  UniqueWeapons: "Unique Weapons",
  UniqueArmours: "Unique Armours",
  UniqueAccessories: "Unique Accessories",
  UniqueJewels: "Unique Jewels",
  UniqueFlasks: "Unique Flasks",
  UniqueCharms: "Unique Charms",
  UniqueTablets: "Unique Tablets",
  UniqueSanctumRelics: "Unique Relics",
};

export const ALL = "*";
export const FAV = "fav";

/** Entry whose icon stands for a category in the picker: Divine Orb for
 * currency, else the most traded (or most valuable) entry. */
export function categoryIconItem(type: string, entries: FlatPriceEntry[]): string | undefined {
  if (type === "Currency" && entries.some((e) => e.name === "Divine Orb")) return "Divine Orb";
  let best: FlatPriceEntry | undefined;
  for (const e of entries) {
    const score = e.volumePrimaryValue ?? 0;
    const bestScore = best?.volumePrimaryValue ?? 0;
    if (!best || score > bestScore || (score === bestScore && e.primaryValue > best.primaryValue)) {
      best = e;
    }
  }
  return best?.name;
}

/** Item-database name for an entry: drops the "(Level 20)" style suffix
 * poe.ninja appends to uncut gems. */
export function iconLookupName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, "");
}

export function categoryOptions(types: string[]): Array<{ id: string; label: string }> {
  const known = Object.keys(CATEGORY_LABELS).filter((t) => types.includes(t));
  const extra = types.filter((t) => !(t in CATEGORY_LABELS)).sort();
  return [
    { id: ALL, label: "All" },
    ...[...known, ...extra].map((id) => ({ id, label: CATEGORY_LABELS[id] ?? id })),
  ];
}

/** SVG polyline points for a 7-day trend, in a w x h box. Null points skipped. */
export function sparkPoints(data: Array<number | null>, w: number, h: number): string {
  const pts = data
    .map((v, i) => [i, v] as const)
    .filter((p): p is readonly [number, number] => p[1] !== null);
  if (pts.length < 2) return "";
  const vals = pts.map((p) => p[1]);
  const min = Math.min(...vals);
  const span = Math.max(...vals) - min || 1;
  const step = w / (data.length - 1);
  return pts
    .map(([i, v]) => `${(i * step).toFixed(1)},${(h - ((v - min) / span) * h).toFixed(1)}`)
    .join(" ");
}

/** A divine-denominated value expressed in a unit whose own price is `unitDivine`. */
export function convert(valueDivine: number, unitDivine: number): number {
  return valueDivine / unitDivine;
}

/** How many of `unit` one divine buys; unit price given in divine. */
export function perDivine(unitPriceDivine: number | undefined): number | null {
  if (!unitPriceDivine || unitPriceDivine <= 0) return null;
  return 1 / unitPriceDivine;
}

export interface MarketRow {
  name: string;
  /** name to look the icon up by (no variant) */
  baseName: string;
  value: number;
  volume?: number;
  /** poe.ninja overview type and id, for the details lookup */
  type?: string;
  detailsId: string;
  sparkline?: FlatPriceEntry["sparkline"];
  /** poe.ninja picture, when the item is not in the app's item data */
  icon?: string;
}

/** Filtered (every search word must appear) and sorted by value, highest first. */
export function marketRows(
  entries: Array<FlatPriceEntry & { type?: string }>,
  search: string,
  limit: number,
): MarketRow[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const out: MarketRow[] = [];
  for (const e of entries) {
    const name = e.variant ? `${e.name} (${e.variant})` : e.name;
    const lower = name.toLowerCase();
    if (!words.every((w) => lower.includes(w))) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push({
      name,
      baseName: e.name,
      value: e.primaryValue,
      volume: e.volumePrimaryValue,
      type: e.type,
      detailsId: e.detailsId,
      sparkline: e.sparkline,
      icon: e.icon,
    });
  }
  out.sort((a, b) => b.value - a.value);
  return out.slice(0, limit);
}
