import type { FlatPriceEntry } from "./Prices";

// poe.ninja exchange categories that the EE2 price feed
// (api.exiledexchange2.dev) does not carry yet. Fetched straight from
// poe.ninja when missing from the feed; dropped from here once the feed has
// them. Forgemarks = the Conquerors of Wraeclast league materials.
export const EXTRA_EXCHANGE_TYPES = ["Forgemarks"];

export function exchangeOverviewUrl(league: string, type: string): string {
  return `poe.ninja/poe2/api/economy/exchange/current/overview?league=${encodeURIComponent(league)}&type=${encodeURIComponent(type)}`;
}

interface ExchangeOverview {
  lines?: Array<{
    id: string;
    primaryValue: number;
    volumePrimaryValue?: number;
    sparkline?: { totalChange: number; data: Array<number | null> };
  }>;
  items?: Array<{ id: string; name: string; detailsId: string; image?: string }>;
}

/** A poe.ninja exchange overview as feed entries (values in divine, like the feed). */
export function exchangeToFlat(json: unknown): FlatPriceEntry[] {
  const data = json as ExchangeOverview;
  const items = new Map((data.items ?? []).map((i) => [i.id, i]));
  const out: FlatPriceEntry[] = [];
  for (const line of data.lines ?? []) {
    const item = items.get(line.id);
    if (!item || typeof line.primaryValue !== "number") continue;
    out.push({
      name: item.name,
      primaryValue: line.primaryValue,
      detailsId: item.detailsId,
      volumePrimaryValue: line.volumePrimaryValue,
      sparkline: line.sparkline,
      icon: item.image?.startsWith("https://assets.poe.ninja/") ? item.image : undefined,
    });
  }
  return out;
}
