import { describe, expect, it } from "vitest";
import { panelSignal } from "@/web/expedition-check/panel-signal";
import {
  assignValueTiers,
  priceColorClass,
  type DisplayRow,
} from "@/web/expedition-check/reward-rows";

const lines = (...texts: string[]) => texts.map((text) => ({ text }));
const row = (totalValue: number | null) =>
  ({ totalValue, valueTier: null }) as DisplayRow;

describe("panelSignal", () => {
  it("is strong on a reward row, weak on stray text, none on nothing", () => {
    expect(panelSignal(lines("2x Divine Orb"))).toBe("strong");
    expect(panelSignal(lines("Support: Concussive Runes"))).toBe("strong");
    expect(panelSignal(lines("Overgrown Clam"))).toBe("weak");
    expect(panelSignal(lines("ab", "12"))).toBe("none");
    expect(panelSignal([])).toBe("none");
  });
});

describe("assignValueTiers", () => {
  it("marks the best and worst priced rows only", () => {
    const rows = [row(3), row(null), row(1), row(2)];
    assignValueTiers(rows);
    expect(rows.map((r) => r.valueTier)).toEqual(["high", null, "low", "mid"]);
  });

  it("gives no colour when the player turned colours off", () => {
    const rows = [row(3), row(1)];
    assignValueTiers(rows);
    expect(priceColorClass(rows[0], true)).not.toBe(
      priceColorClass(rows[1], true),
    );
    expect(priceColorClass(rows[0], false)).toBe(
      priceColorClass(rows[1], false),
    );
  });
});
