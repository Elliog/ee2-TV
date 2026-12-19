import { describe, expect, it } from "vitest";
import { ALL, categoryOptions, marketRows } from "@/web/market-prices/market";

const e = (name: string, primaryValue: number, variant?: string) => ({
  name,
  primaryValue,
  detailsId: name,
  variant,
});

describe("marketRows", () => {
  const entries = [
    e("Exalted Orb", 0.01),
    e("Divine Orb", 1),
    e("Orb of Chance", 0.002),
    e("Divine Orb", 1),
    e("Uncut Skill Gem", 0.3, "Level 20"),
  ];
  it("sorts by value and dedupes", () => {
    expect(marketRows(entries, "", 10).map((r) => r.name)).toEqual([
      "Divine Orb",
      "Uncut Skill Gem (Level 20)",
      "Exalted Orb",
      "Orb of Chance",
    ]);
  });
  it("matches every search word", () => {
    expect(marketRows(entries, "orb ch", 10).map((r) => r.name)).toEqual(["Orb of Chance"]);
  });
  it("limits", () => {
    expect(marketRows(entries, "", 1)).toHaveLength(1);
  });
});

describe("categoryOptions", () => {
  it("puts All first and labels known types", () => {
    const opts = categoryOptions(["Ritual", "Currency", "NewThing"]);
    expect(opts[0].id).toBe(ALL);
    expect(opts.map((o) => o.label)).toEqual(["All", "Currency", "Omens", "NewThing"]);
  });
});

describe("helpers", async () => {
  const m = await import("@/web/market-prices/market");
  it("sparkPoints spans the box", () => {
    expect(m.sparkPoints([0, 10, null, 5], 30, 10)).toBe("0.0,10.0 10.0,0.0 30.0,5.0");
    expect(m.sparkPoints([1], 30, 10)).toBe("");
  });
  it("perDivine", () => {
    expect(m.perDivine(0.25)).toBe(4);
    expect(m.perDivine(0)).toBeNull();
  });
  it("iconLookupName strips level suffix", () => {
    expect(m.iconLookupName("Uncut Skill Gem (Level 20)")).toBe("Uncut Skill Gem");
  });
  it("categoryIconItem prefers Divine Orb then volume", () => {
    expect(m.categoryIconItem("Currency", [e("Exalted Orb", 0.01), e("Divine Orb", 1)])).toBe("Divine Orb");
    expect(
      m.categoryIconItem("Runes", [
        { ...e("A", 1), volumePrimaryValue: 1 },
        { ...e("B", 0.1), volumePrimaryValue: 9 },
      ]),
    ).toBe("B");
  });
});

describe("convert", async () => {
  const m = await import("@/web/market-prices/market");
  it("divine value into another unit", () => {
    // 1 div item, exalted at 1/280 div -> 280 ex
    expect(m.convert(1, 1 / 280)).toBeCloseTo(280);
  });
});
