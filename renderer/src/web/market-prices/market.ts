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

export function categoryOptions(types: string[]): Array<{ id: string; label: string }> {
  const known = Object.keys(CATEGORY_LABELS).filter((t) => types.includes(t));
  const extra = types.filter((t) => !(t in CATEGORY_LABELS)).sort();
  return [
    { id: ALL, label: "All" },
    ...[...known, ...extra].map((id) => ({ id, label: CATEGORY_LABELS[id] ?? id })),
  ];
}

export interface MarketRow {
  name: string;
  value: number;
}

/** Filtered (every search word must appear) and sorted by value, highest first. */
export function marketRows(
  entries: FlatPriceEntry[],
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
    out.push({ name, value: e.primaryValue });
  }
  out.sort((a, b) => b.value - a.value);
  return out.slice(0, limit);
}
