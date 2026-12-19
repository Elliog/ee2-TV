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

describe("market-detail", async () => {
  const d = await import("@/web/market-prices/market-detail");
  it("builds the poe.ninja details url", () => {
    expect(d.detailUrl("Conquerors of Wraeclast", "Currency", "orb-of-annulment")).toBe(
      "poe.ninja/poe2/api/economy/exchange/current/details?league=Conquerors+of+Wraeclast&type=Currency&id=orb-of-annulment",
    );
  });
  it("parses pairs and drops junk", () => {
    expect(
      d.parsePairs({
        pairs: [
          { id: "divine", rate: 0.2484, volumePrimaryValue: 5559, history: [] },
          { id: "exalted", rate: 59.01, volumePrimaryValue: 908.8 },
          { id: "chaos", rate: 0 },
          { rate: 3 },
        ],
      }),
    ).toEqual([
      { currency: "divine", rate: 0.2484, volume: 5559 },
      { currency: "exalted", rate: 59.01, volume: 908.8 },
    ]);
    expect(d.parsePairs(null)).toEqual([]);
  });
});
