// The rows the widget draws, and how their prices compare.
import type { ManualTarget } from "./manual-trade";
import type { ResolvedRune } from "./rune-value";

export interface RawRow {
  text: string;
  /** fraction (0-1) of the capture region's height */
  y: number;
  /** fraction (0-1) of the capture region's height */
  height: number;
}

export interface DisplayRow {
  quantity: number;
  displayName: string;
  priceText: string;
  /** fraction (0-1) of the capture region's height - see rowStyle() in the widget */
  y: number;
  height: number;
  /** total (quantity-adjusted) value in the same unit price-match.ts's entries
   * use, null when unresolved - the ranking key for valueTier below, kept
   * separate from priceText since that's already formatted/currency-converted
   * for display and no longer comparable across rows. */
  totalValue: number | null;
  /** rank among this poll's *other resolved* rows - null when unresolved (a "?"
   * row is never colored regardless of this or the colorCodeValues setting).
   * See assignValueTiers() for how ties are handled. */
  valueTier: "high" | "mid" | "low" | null;
  /** Every rune of the recipe the reward text names - empty when the rune layer
   * is off or the text does not resolve to one recipe. Names do not need a
   * detected strip; the strip only adds per-slot gilding (null when absent).
   *
   * Gilding is a property of each rune (`carriesForward`), NOT a single "the
   * caged one" field: a row can carry more than one gilded rune. An earlier
   * version stored one here and silently dropped the rest. */
  runes: ResolvedRune[];
  /** Set when no poe.ninja price resolved: a click runs a one-off trade search
   * (manual-trade.ts). Its result, once known, replaces priceText. */
  manual: ManualTarget | null;
  clickable: boolean;
  loading: boolean;
}

// Ranks by total value among this poll's own resolved rows - relative, not an
// absolute currency cutoff, so it stays meaningful as the league's economy
// drifts over time without ever needing retuning, and it directly answers the
// actual decision under a timer: "which of these specific options is best,"
// not "is this above some number picked three leagues ago." The highest value
// is tiered "high" and the lowest "low" even when only one resolved row exists
// (or every resolved row ties) - "this is the best available" is still a true,
// non-misleading statement with only one option, so there's no separate
// "can't compare" state to design for.
export function assignValueTiers(rows: DisplayRow[]): void {
  const values = rows
    .map((r) => r.totalValue)
    .filter((v): v is number => v !== null);
  if (values.length === 0) return;

  const max = Math.max(...values);
  const min = Math.min(...values);
  for (const row of rows) {
    if (row.totalValue === null) continue;
    row.valueTier =
      row.totalValue === max ? "high" : row.totalValue === min ? "low" : "mid";
  }
}

const VALUE_TIER_CLASS: Record<"high" | "mid" | "low", string> = {
  high: "text-green-400",
  mid: "text-yellow-400",
  low: "text-red-400",
};

export function priceColorClass(row: DisplayRow, colorCode: boolean): string {
  if (row.manual) return "text-gray-300";
  if (row.priceText === "?") return "text-gray-500";
  if (colorCode && row.valueTier) return VALUE_TIER_CLASS[row.valueTier];
  return "text-gray-100";
}
