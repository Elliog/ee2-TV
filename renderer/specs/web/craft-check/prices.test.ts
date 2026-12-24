import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrencyPrices } from "@/web/craft-check/prices";

const state = vi.hoisted(() => ({ core: "exalted", feed: {} as object }));
vi.mock("@/web/background/Prices", () => ({
  usePoeninja: () => ({
    initialLoading: () => false,
    getFlatPriceEntries: () =>
      Object.entries(state.feed).map(([name, primaryValue]) => ({
        name,
        primaryValue,
      })),
    xchgRateCurrency: {
      get value() {
        return { id: state.core };
      },
    },
  }),
}));

const EXALTED = "/images/exa.png";
const CHAOS = "/images/chaos.png";
const DIVINE = "/images/divine.png";

describe("craft costs", () => {
  beforeEach(() => {
    state.core = "exalted";
    // 1 divine = 200 exalted = 40 chaos
    state.feed = { "Divine Orb": 1, "Exalted Orb": 0.005, "Chaos Orb": 0.025 };
  });

  it("are written in Exalted by default", () => {
    expect(useCurrencyPrices().money(12.5)).toEqual({
      text: "12.5",
      icon: EXALTED,
    });
  });

  it("are written in the core currency picked in the price check", () => {
    state.core = "chaos";
    const { money } = useCurrencyPrices();
    expect(money(12.5)).toEqual({ text: "2.5", icon: CHAOS });
    expect(money(0.1)).toEqual({ text: "0.02", icon: CHAOS });
  });

  it("are in divines from one Divine Orb up, whatever the currency", () => {
    for (const core of ["exalted", "chaos"]) {
      state.core = core;
      expect(useCurrencyPrices().money(300)).toEqual({
        text: "1.5",
        icon: DIVINE,
      });
    }
  });

  it("stay in Exalted when the feed has no Chaos Orb price", () => {
    state.core = "chaos";
    state.feed = { "Exalted Orb": 0.005 };
    expect(useCurrencyPrices().money(12.5).icon).toBe(EXALTED);
  });
});
