import { computed } from "vue";
import { usePoeninja } from "@/web/background/Prices";
import { CATEGORY_LABELS } from "@/web/market-prices/market";

const CATEGORIES = Object.keys(CATEGORY_LABELS);
const EXALTED = "Exalted Orb";
const CHAOS = "Chaos Orb";
const DIVINE = "Divine Orb";

/** Currency prices in Exalted Orbs, from the poe.ninja feed. */
export function useCurrencyPrices() {
  const { getFlatPriceEntries, initialLoading, xchgRateCurrency } =
    usePoeninja();
  const entries = computed(() => {
    // The feed itself is not reactive; its loading state is.
    initialLoading();
    return new Map(getFlatPriceEntries(CATEGORIES).map((e) => [e.name, e]));
  });

  function priceOf(name: string): number | null {
    const unit = entries.value.get(EXALTED)?.primaryValue;
    const value = entries.value.get(name)?.primaryValue;
    return unit && value !== undefined ? value / unit : null;
  }

  /** Total of several currencies; `missing` counts those without a price. */
  function costOf(names: string[]): { ex: number; missing: number } {
    const prices = names.map(priceOf);
    return {
      ex: prices.reduce<number>((sum, p) => sum + (p ?? 0), 0),
      missing: prices.filter((p) => p === null).length,
    };
  }

  /**
   * "12.5" and the icon of its unit: the core currency picked in the price check, or
   * divines from one Divine Orb up.
   */
  function money(ex: number): { text: string; icon: string } {
    const { price, icon } = unitFor(ex);
    const n = ex / price;
    const digits = n >= 100 ? 0 : n >= 10 ? 1 : 2;
    return {
      text: String(Number(n.toFixed(digits))),
      icon,
    };
  }

  /** What to write an amount in, and the price of one in Exalted. */
  function unitFor(ex: number): { price: number; icon: string } {
    const divine = priceOf(DIVINE);
    if (divine && ex >= divine) {
      return { price: divine, icon: "/images/divine.png" };
    }
    const chaos = priceOf(CHAOS);
    if (chaos && xchgRateCurrency.value?.id === "chaos") {
      return { price: chaos, icon: "/images/chaos.png" };
    }
    return { price: 1, icon: "/images/exa.png" };
  }

  const iconOf = (name: string) => entries.value.get(name)?.icon ?? "";
  return { priceOf, costOf, money, iconOf };
}
