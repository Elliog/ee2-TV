import { describe, expect, it } from "vitest";
import {
  cooldownLeft,
  manualQuery,
  manualTarget,
} from "@/web/expedition-check/manual-trade";

describe("manualTarget", () => {
  it("reads gem level and name", () => {
    expect(manualTarget("Skill Level 20: Conductive Runes")).toEqual({
      type: "Conductive Runes",
      gemLevel: 20,
      isGem: true,
    });
  });
  it("support without level", () => {
    expect(manualTarget("Support: Concussive Runes")).toEqual({
      type: "Concussive Runes",
      gemLevel: null,
      isGem: true,
    });
  });
  it("plain item, quantity stripped", () => {
    expect(manualTarget("2x Verisium Pile")?.type).toBe("Verisium Pile");
    expect(manualTarget("Verisium Pile")?.type).toBe("Verisium Pile");
  });
});

describe("manualQuery", () => {
  it("filters gem level", () => {
    const q = manualQuery({ type: "Repulsion", gemLevel: 20, isGem: true });
    expect(q.query.type).toBe("Repulsion");
    expect(q.query.filters.misc_filters?.filters.gem_level?.min).toBe(20);
    expect(q.sort.price).toBe("asc");
  });
  it("no level filter when unknown", () => {
    const q = manualQuery({ type: "Verisium Pile", gemLevel: null, isGem: false });
    expect(q.query.filters.misc_filters).toBeUndefined();
  });
});

describe("cooldown", () => {
  it("is ready before any request", () => {
    expect(cooldownLeft()).toBe(0);
  });
});

describe("panel title rejection", async () => {
  const { parseLine } = await import("@/web/expedition-check/parsing");
  it.each([
    "Runeshape Combinations",
    "Rune shape Combinatlons",
    "Runeshdpe Comblnations",
    "Runeshape",
  ])("rejects %s", (t) => {
    expect(parseLine(t)).toBeNull();
  });
  it.each(["Verisium Pile", "1x Craiceann's Rune of Recovery", "Skill: Repulsion"])(
    "keeps %s",
    (t) => {
      expect(parseLine(t)).not.toBeNull();
    },
  );
});

describe("ocr noise", async () => {
  const { looksLikeOcrNoise } = await import("@/web/expedition-check/parsing");
  it("flags glyph garbage", () => {
    expect(looksLikeOcrNoise("iwat10l6")).toBe(true);
  });
  it("keeps real names", () => {
    expect(looksLikeOcrNoise("skill level 20 conductive runes")).toBe(false);
    expect(looksLikeOcrNoise("craiceann5 rune of recovery")).toBe(false);
  });
});
