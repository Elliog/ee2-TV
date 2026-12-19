// On-demand trade lookup for reward rows that poe.ninja does not price (cut
// skill/support gems, odd items). Never automatic: one user click = at most one
// search + one fetch, behind a global cooldown and a per-name cache, so a
// panel full of "?" can never turn into a burst against the trade API.
import {
  requestResults,
  requestTradeResultList,
  type TradeRequest,
} from "../price-check/trade/pathofexile-trade";
import { displayRounding } from "../background/Prices";

/** Minimum gap between two manual lookups, whatever row is clicked. */
export const MANUAL_COOLDOWN_MS = 4000;
const CACHE_TTL_MS = 15 * 60 * 1000;
/** Price shown = Nth cheapest listing (1-based), to step over the usual
 * single underpriced bait listing. */
const PICK_NTH = 3;
const FETCH_COUNT = 10;

const GEM_LINE = /^\s*(skill|spirit|support)\b(?:\s+level\s+(\d+))?\s*:\s*(.+?)\s*$/i;
const QTY_PREFIX = /^\s*\d+\s*x\s+/i;

export interface ManualTarget {
  type: string;
  gemLevel: number | null;
  isGem: boolean;
}

/** Turns a raw OCR reward line into what to search for. */
export function manualTarget(rawText: string): ManualTarget | null {
  const gem = rawText.match(GEM_LINE);
  if (gem) {
    const type = gem[3].trim();
    if (!type) return null;
    return { type, gemLevel: gem[2] ? Number(gem[2]) : null, isGem: true };
  }
  const type = rawText.replace(QTY_PREFIX, "").trim();
  if (type.length < 3) return null;
  return { type, gemLevel: null, isGem: false };
}

export function manualQuery(target: ManualTarget): TradeRequest {
  const body: TradeRequest = {
    query: {
      status: { option: "available" },
      type: target.type,
      stats: [{ type: "and", filters: [] }],
      filters: {},
    },
    sort: { price: "asc" },
  };
  if (target.gemLevel !== null) {
    body.query.filters.misc_filters = {
      filters: { gem_level: { min: target.gemLevel } },
    };
  }
  return body;
}

export type ManualState =
  | { kind: "loading" }
  | { kind: "done"; text: string; at: number }
  | { kind: "error"; text: string; at: number };

const cache = new Map<string, ManualState>();
let lastRequestAt = 0;

function cacheKey(t: ManualTarget, league: string): string {
  return `${league}|${t.type.toLowerCase()}|${t.gemLevel ?? ""}`;
}

export function cachedManual(t: ManualTarget, league: string): ManualState | undefined {
  const hit = cache.get(cacheKey(t, league));
  if (hit && hit.kind !== "loading" && Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(cacheKey(t, league));
    return undefined;
  }
  return hit;
}

/** Milliseconds left before another manual lookup may hit the API (0 = ready). */
export function cooldownLeft(now = Date.now()): number {
  return Math.max(0, lastRequestAt + MANUAL_COOLDOWN_MS - now);
}

// Clicks are queued, never dropped: the row shows its spinner at once, and the
// queue spaces the actual requests MANUAL_COOLDOWN_MS apart, one at a time.
let queue: Promise<void> = Promise.resolve();

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Returns false when there is nothing to do (already cached or queued). */
export function runManual(
  t: ManualTarget,
  league: string,
  onUpdate: () => void,
): boolean {
  const key = cacheKey(t, league);
  const hit = cachedManual(t, league);
  if (hit && hit.kind !== "error") return false;

  cache.set(key, { kind: "loading" });
  onUpdate();
  queue = queue.then(async () => {
    const wait = cooldownLeft();
    if (wait > 0) await sleep(wait);
    try {
      cache.set(key, await lookup(t, league));
    } catch (e) {
      console.warn(e);
      cache.set(key, { kind: "error", text: "err", at: Date.now() });
    } finally {
      lastRequestAt = Date.now();
      onUpdate();
    }
  });
  return true;
}

async function lookup(t: ManualTarget, league: string): Promise<ManualState> {
  lastRequestAt = Date.now();
  const search = await requestTradeResultList(manualQuery(t), league);
  if (!search.result.length) {
    return { kind: "done", text: "0 listing", at: Date.now() };
  }
  const results = await requestResults(
    search.id,
    search.result.slice(0, FETCH_COUNT),
    { accountName: "" },
  );
  const priced = results.filter((r) => r.priceAmount > 0);
  const pick = priced[Math.min(PICK_NTH, priced.length) - 1];
  if (!pick) return { kind: "done", text: "0 listing", at: Date.now() };
  return {
    kind: "done",
    text: `~${displayRounding(pick.priceAmount)} ${pick.priceCurrency}`,
    at: Date.now(),
  };
}
