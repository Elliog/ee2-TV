// Real per-currency market prices for one exchange item, from poe.ninja's
// details endpoint (host already allowed by main/src/proxy.ts). Fetched only on
// hover, debounced by the caller, cached per item, one request at a time.
import { Host } from "@/web/background/IPC";

export interface PairPrice {
  /** "divine" | "exalted" | "chaos" ... */
  currency: string;
  /** price of ONE item in that currency */
  rate: number;
  /** 24h volume, in divine */
  volume: number;
}

type DetailState =
  | { kind: "loading" }
  | { kind: "done"; pairs: PairPrice[]; at: number }
  | { kind: "error"; at: number };

const TTL_MS = 10 * 60 * 1000;
const ERROR_RETRY_MS = 60 * 1000;
const cache = new Map<string, DetailState>();
let queue: Promise<void> = Promise.resolve();

export function detailKey(league: string, type: string, detailsId: string): string {
  return `${league}|${type}|${detailsId}`;
}

export function detailUrl(league: string, type: string, detailsId: string): string {
  const q = new URLSearchParams({ league, type, id: detailsId });
  return `poe.ninja/poe2/api/economy/exchange/current/details?${q.toString()}`;
}

export function parsePairs(json: unknown): PairPrice[] {
  const pairs = (json as { pairs?: unknown[] })?.pairs;
  if (!Array.isArray(pairs)) return [];
  return pairs.flatMap((p) => {
    const { id, rate, volumePrimaryValue } = p as Record<string, unknown>;
    if (typeof id !== "string" || typeof rate !== "number" || rate <= 0) return [];
    return [{ currency: id, rate, volume: typeof volumePrimaryValue === "number" ? volumePrimaryValue : 0 }];
  });
}

export function cachedDetail(key: string, now = Date.now()): DetailState | undefined {
  const hit = cache.get(key);
  if (!hit || hit.kind === "loading") return hit;
  const ttl = hit.kind === "error" ? ERROR_RETRY_MS : TTL_MS;
  if (now - hit.at > ttl) {
    cache.delete(key);
    return undefined;
  }
  return hit;
}

export function requestDetail(
  league: string,
  type: string,
  detailsId: string,
  onUpdate: () => void,
): void {
  const key = detailKey(league, type, detailsId);
  if (cachedDetail(key)) return;
  cache.set(key, { kind: "loading" });
  onUpdate();
  queue = queue.then(async () => {
    try {
      const res = await Host.proxy(detailUrl(league, type, detailsId));
      if (!res.ok) throw new Error(`poe.ninja ${res.status}`);
      cache.set(key, { kind: "done", pairs: parsePairs(await res.json()), at: Date.now() });
    } catch (e) {
      console.warn(e);
      cache.set(key, { kind: "error", at: Date.now() });
    } finally {
      onUpdate();
    }
  });
}
