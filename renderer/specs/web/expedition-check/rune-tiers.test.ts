import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { runeGrade, type RuneTiersFile } from "@/web/expedition-check/rune-value";

const tiers: RuneTiersFile = JSON.parse(
  readFileSync(resolve(__dirname, "../../../public/data/expedition/rune-tiers.json"), "utf8"),
);

describe("rune tier list", () => {
  it("lists each rune once", () => {
    const ids = Object.values(tiers.tiers).flat();
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("grades runes as the poe2mt tier list", () => {
    expect(runeGrade(tiers, "opulent")).toBe("S+");
    expect(runeGrade(tiers, "bond")).toBe("S");
    expect(runeGrade(tiers, "oath")).toBe("A");
    expect(runeGrade(tiers, "sky")).toBe("B");
    expect(runeGrade(tiers, "moon")).toBe("C");
    expect(runeGrade(tiers, "bait")).toBeNull();
    expect(runeGrade(null, "opulent")).toBeNull();
  });
});
