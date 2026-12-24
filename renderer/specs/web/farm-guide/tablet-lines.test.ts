import { describe, expect, it } from "vitest";
import { hasBest, neededMods, tabletSearch } from "@/web/farm-guide/match";
import { PROFILES } from "@/web/farm-guide/profiles";

describe("the tablets of a farm profile", () => {
  it.each(PROFILES.map((p) => [p.id, p] as const))(
    "%s: lines with different searches read differently",
    (_id, profile) => {
      const lines = profile.tablets.map((s) => `${s.name} ${neededMods(s)}`);
      const searches = profile.tablets.map((s) => tabletSearch(s, hasBest(s)));
      expect(new Set(lines).size).toBe(new Set(searches).size);
    },
  );
});
