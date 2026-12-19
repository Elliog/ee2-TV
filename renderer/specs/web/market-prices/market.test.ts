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
