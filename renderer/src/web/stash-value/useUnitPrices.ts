import { ITEM_BY_REF } from "@/assets/data";
import { usePoeninja } from "@/web/background/Prices";

export function iconOf(name: string | null): string | null {
  return name ? (ITEM_BY_REF("ITEM", name)?.[0]?.icon ?? null) : null;
}

/**
 * findPriceByQuery scans the whole price database text, so remember unit prices until the
 * next price download. Reading pricesVersion also makes every computed that prices anything
 * recompute when new prices arrive.
 */
export function useUnitPrices() {
  const { findPriceByQuery, pricesVersion } = usePoeninja();
  let memo = new Map<string, number | null>();
  let memoVersion = -1;

  /** Price of one, in divines; null if unpriced. */
  return function unitPrice(name: string | null): number | null {
    if (!name) return null;
    if (memoVersion !== pricesVersion.value) {
      memo = new Map();
      memoVersion = pricesVersion.value;
    }
    let p = memo.get(name);
    if (p === undefined) {
      p = findPriceByQuery({ ns: "ITEM", name })?.primaryValue ?? null;
      memo.set(name, p);
    }
    return p;
  };
}
