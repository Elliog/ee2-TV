import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { runeVerdict, type RuneTiersFile } from "@/web/expedition-check/rune-value";
import { isNotable, markerText } from "@/web/expedition-check/rune-display";

const ratings: RuneTiersFile = JSON.parse(
  readFileSync(resolve(__dirname, "../../../public/data/expedition/rune-tiers.json"), "utf8"),
);

const resolved = (id: string) => ({
  index: 0,
  runeId: id,
  ...runeVerdict(ratings, id),
  carriesForward: true,
  tier: "none" as const,
});

describe("rune tier list", () => {
  it("lists each rune once", () => {
    const ids = Object.values(ratings.tiers).flat();
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("grades runes as the poe2mt tier list", () => {
    expect(runeVerdict(ratings, "opulent")).toMatchObject({ grade: "S+", rating: "great" });
    expect(runeVerdict(ratings, "bond").grade).toBe("S");
    expect(runeVerdict(ratings, "oath").grade).toBe("A");
    expect(runeVerdict(ratings, "sky").grade).toBe("B");
    expect(runeVerdict(ratings, "moon").grade).toBe("C");
    expect(runeVerdict(ratings, "bait")).toMatchObject({ grade: null, rating: "unrated" });
  });

  it("shows the grade after the name and flags S+ and S only", () => {
    expect(markerText(resolved("opulent"))).toBe("opulent S+");
    expect(markerText(resolved("death"))).toBe("death S");
    expect([resolved("opulent"), resolved("power"), resolved("time"), resolved("ward")].map(isNotable)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});
