import { describe, expect, it } from "vitest";
import { buildPriceIndex, resolvePrice } from "@/web/expedition-check/price-match";
import { joinEligibleRows, joinRows } from "@/web/expedition-check/row-join";
import { isFewCharsAway, normalizeComboRowText, resolveRecipe } from "@/web/expedition-check/rune-identity";
import { GOLD_BINS, slotGoldShares, slotsForStrip } from "@/web/expedition-check/rune-slots";
import { resolveRowRunes, runesForRewardRow, type RuneTiersFile } from "@/web/expedition-check/rune-value";
import { rowHighlights, runesToShow, runeTitle, markerClass } from "@/web/expedition-check/rune-display";
import { migrateRewardNames, rowsWidth } from "@/web/expedition-check/reward-names";
import { emptyReason, nextOcrStatus, ocrStatusLine, showTooWideHint } from "@/web/expedition-check/scan-status";
import { regionKey } from "@/web/expedition-check/region-follow";

const entry = (name: string, primaryValue = 1, variant?: string) => ({ name, primaryValue, detailsId: name, variant });

describe("resolvePrice", () => {
  const index = buildPriceIndex([
    entry("Divine Orb", 1),
    entry("Exalted Orb", 0.003),
    entry("Farrul's Rune of the Chase", 2),
    entry("Farrul's Rune of Grace", 3),
    entry("Uncut Skill Gem", 0.3, "Level 20"),
  ]);

  it("matches exactly, with the variant in the key", () => {
    expect(resolvePrice("divine orb", index)).toMatchObject({ entry: { name: "Divine Orb" }, exact: true });
    expect(resolvePrice("uncut skill gem level 20", index)?.entry.variant).toBe("Level 20");
  });

  it("folds OCR digits back to letters", () => {
    expect(resolvePrice("d1vine 0rb", index)?.entry.name).toBe("Divine Orb");
  });

  it("takes a unique prefix, refuses a shared one", () => {
    expect(resolvePrice("farrul s rune of the", index)?.entry.name).toBe("Farrul's Rune of the Chase");
    expect(resolvePrice("farrul s rune", index)).toBeNull();
  });

  it("fuzzy matches a close misread, not a distant one", () => {
    const r = resolvePrice("exalted orh", index);
    expect(r?.entry.name).toBe("Exalted Orb");
    expect(resolvePrice("chaos orb", index)).toBeNull();
    expect(resolvePrice("orb", index)).toBeNull();
  });
});

describe("joinRows", () => {
  const band = (y: number, height: number, cells = 1) => ({ y, height, cells: Array(cells).fill(0) });

  it("joins a text row to the band containing its centre, else the band just above", () => {
    const strips = [band(0.1, 0.05), band(0.3, 0.05)];
    const text = [
      { y: 0.11, height: 0.02 },
      { y: 0.352, height: 0.02 },
    ];
    expect(joinRows(text, strips)).toEqual([strips[0], strips[1]]);
  });

  it("ignores empty strips, far bands and bands below", () => {
    const strips = [band(0.1, 0.05, 0), band(0.5, 0.05)];
    expect(joinRows([{ y: 0.11, height: 0.02 }, { y: 0.3, height: 0.02 }], strips)).toEqual([null, null]);
  });

  it("gives a strip to one row only, the nearest", () => {
    const strips = [band(0.1, 0.1)];
    expect(joinRows([{ y: 0.1, height: 0.02 }, { y: 0.14, height: 0.02 }], strips)).toEqual([null, strips[0]]);
  });

  it("leaves ineligible rows out of the contest", () => {
    const strips = [band(0.1, 0.1)];
    const text = [{ y: 0.14, height: 0.02 }, { y: 0.1, height: 0.02 }];
    expect(joinEligibleRows(text, strips, [false, true])).toEqual([null, strips[0]]);
  });
});

const table = {
  combinations: [
    { name: "Adept Rune", level: 0, quantity: 1, runes: ["moon", "vision"] },
    { name: "Uncut Skill Gem (Level 19)", level: 0, quantity: 1, runes: ["opulent", "death"] },
    { name: "Uncut Skill Gem (Level 20)", level: 0, quantity: 1, runes: ["power", "bond", "time"] },
    { name: "Exalted Orb", level: 0, quantity: 2, runes: ["sky", "ward"] },
    { name: "Exalted Orb", level: 0, quantity: 3, runes: ["sky", "ward", "life"] },
  ],
};

describe("resolveRecipe", () => {
  it("normalizes level and quantity out of the row text", () => {
    expect(normalizeComboRowText("2x Exalted Orb")).toMatchObject({ key: "exaltedorb", quantity: 2, level: null });
    expect(normalizeComboRowText("Uncut Skill Gem (Level 20)")).toMatchObject({ key: "uncutskillgem", level: 20 });
  });

  it("resolves by name, then level, quantity and rune count", () => {
    expect(resolveRecipe(table, "Adept Rune")).toMatchObject({ status: "resolved", recipe: { runes: ["moon", "vision"] } });
    expect(resolveRecipe(table, "Adpet Rune")).toMatchObject({ status: "resolved" });
    expect(resolveRecipe(table, "Uncut Skill Gem (Level 20)")).toMatchObject({ recipe: { runes: ["power", "bond", "time"] } });
    expect(resolveRecipe(table, "3x Exalted Orb")).toMatchObject({ recipe: { quantity: 3 } });
    expect(resolveRecipe(table, "Exalted Orb", 2)).toMatchObject({ recipe: { quantity: 2 } });
  });

  it("says why it cannot decide", () => {
    expect(resolveRecipe(table, "Exalted Orb")).toMatchObject({ status: "ambiguous", reason: "quantity" });
    expect(resolveRecipe(table, "Uncut Skill Gem")).toMatchObject({ status: "ambiguous", reason: "level" });
    expect(resolveRecipe(table, "Mirror of Kalandra").status).toBe("no-match");
  });

  it("allows 1 edit under 8 chars, 2 from 8", () => {
    expect(isFewCharsAway("abcdefg", "abcdefx")).toBe(true);
    expect(isFewCharsAway("abcdefg", "abcdexx")).toBe(false);
    expect(isFewCharsAway("abcdefgh", "abcdefxx")).toBe(true);
  });
});

describe("rune slots", () => {
  const profile = (gilded: boolean[]) => {
    const p = Array(GOLD_BINS).fill(0);
    const per = GOLD_BINS / gilded.length;
    gilded.forEach((g, i) => {
      if (!g) return;
      p[Math.round(i * per) + 1] = 0.5;
      p[Math.round((i + 1) * per) - 2] = 0.5;
    });
    return p;
  };
  const strip = (g: boolean[]) => ({ x: 0, width: 0.5, height: 0.1, goldProfile: profile(g) });

  it("reads gilding per slot from the gold profile", () => {
    // 3 slots, aspect 0.6 -> pitch 0.5*0.6/(3*0.1) = 1
    expect(slotsForStrip(strip([false, true, false]), 3, 0.6)).toEqual([
      { gilded: false },
      { gilded: true },
      { gilded: false },
    ]);
  });

  it("refuses an implausible cut", () => {
    expect(slotGoldShares(strip([true]), 0, 0.6)).toBeNull();
    expect(slotGoldShares(strip([true, true, true]), 3, 5)).toBeNull();
    expect(slotGoldShares({ ...strip([true]), goldProfile: [1] }, 1, 0.2)).toBeNull();
    expect(slotGoldShares(strip([true, true, true]), 3, 0.6, 0.5)).toBeNull();
  });
});

describe("rune values", () => {
  const tiers: RuneTiersFile = { tiers: { "S+": ["opulent"], "S": ["power", "bond"], "A": ["time"], "C": ["moon"] } };
  const cells = (gilded: boolean[]) => ({ cells: gilded.map((g) => ({ carriesForward: g, tier: "gold" as const })) });

  it("names every rune of the recipe with its tier and the strip's gilding", () => {
    const runes = resolveRowRunes(table, tiers, "Uncut Skill Gem (Level 20)", cells([false, true, false]));
    expect(runes.map((r) => [r.runeId, r.grade, r.rating, r.carriesForward])).toEqual([
      ["power", "S", "good", false],
      ["bond", "S", "good", true],
      ["time", "A", "good", false],
    ]);
  });

  it("gives gilding null without a strip and nothing for an ambiguous row", () => {
    expect(resolveRowRunes(table, tiers, "Adept Rune", null).map((r) => [r.grade, r.carriesForward])).toEqual([
      ["C", null],
      [null, null],
    ]);
    expect(resolveRowRunes(table, tiers, "Exalted Orb", null)).toEqual([]);
  });

  it("does nothing when tracking is off or data is missing", () => {
    expect(runesForRewardRow(false, table, tiers, "Adept Rune", null)).toEqual([]);
    expect(runesForRewardRow(true, null, tiers, "Adept Rune", null)).toEqual([]);
  });
});

describe("rune display", () => {
  const r = (runeId: string, grade: string | null, rating: "great" | "good" | "neutral" | "unrated", carriesForward: boolean | null) => ({
    index: 0,
    runeId,
    grade,
    rating,
    carriesForward,
    tier: "none" as const,
  });

  it("names every gilded rune, best tier first, else the best one dimmed", () => {
    const op = r("opulent", "S+", "great", true);
    const moon = r("moon", "C", "neutral", true);
    const bond = r("bond", "S", "good", false);
    expect(rowHighlights([moon, bond, op])).toEqual([op, moon]);
    expect(rowHighlights([r("moon", "C", "neutral", false), bond])).toEqual([bond]);
    expect(rowHighlights([r("bait", null, "unrated", true)])).toEqual([]);
    expect(markerClass(bond)).toContain("opacity-60");
  });

  it("shows only gilded runes in caged mode, all when none is gilded", () => {
    const g = r("bond", "S", "good", true);
    const p = r("moon", "C", "neutral", false);
    expect(runesToShow([g, p], "caged")).toEqual([g]);
    expect(runesToShow([p], "caged")).toEqual([p]);
    expect(runesToShow([g, p], "all")).toEqual([g, p]);
  });

  it("says in the tooltip when gilding was not read", () => {
    expect(runeTitle(r("bond", "S", "good", null))).toBe("bond (S) - gilding not read");
    expect(runeTitle(r("bait", null, "unrated", false))).toContain("Not in the tier list");
  });
});

describe("reward names", () => {
  it("migrates the old checkbox to hidden names", () => {
    const c: { rewardNames?: "hidden" | "short" | "full"; uncapNameWidth?: boolean } = { uncapNameWidth: true };
    migrateRewardNames(c);
    expect(c).toEqual({ rewardNames: "hidden" });
  });

  it("sizes the rows box from the longest row", () => {
    const row = { quantity: 2, displayName: "Exalted Orb", priceText: "12 ex", runes: [] };
    expect(rowsWidth([], "hidden", null)).toBe("26ch");
    expect(rowsWidth([row], "short", null)).toBe("16rem");
    expect(rowsWidth([row], "hidden", null)).toBe("8ch");
    expect(rowsWidth([row], "full", null)).toBe("27ch"); // ceil(14 * 1.1) + 5 + 6
  });
});

describe("scan status", () => {
  it("keeps state on a skipped reply and records errors and language", () => {
    const ok = nextOcrStatus(null, { engineLanguage: "English" }, 1);
    expect(ok).toEqual({ language: "English", error: undefined, at: 1 });
    expect(nextOcrStatus(ok, { skipped: true }, 2)).toBe(ok);
    const failed = nextOcrStatus(ok, { error: "no pack" }, 3);
    expect(failed).toEqual({ error: "no pack", language: "English", at: 3 });
    expect(ocrStatusLine(failed)).toEqual({ key: "ocr_status_failed", arg: "no pack" });
    expect(ocrStatusLine(ok)).toEqual({ key: "ocr_status_ok", arg: "English" });
    expect(ocrStatusLine(null)).toEqual({ key: "ocr_status_unknown" });
  });

  it("tells no text from text without reward rows", () => {
    expect(emptyReason(0)).toBe("no-text");
    expect(emptyReason(3)).toBe("no-reward-rows");
  });

  it("hints a too wide region only when the same scan priced rows but found no strips", () => {
    const base = { trackRunes: true, pricedRows: 2, pricedPressTime: 5, runeReply: { pressTime: 5, rows: 0 } };
    expect(showTooWideHint(base)).toBe(true);
    expect(showTooWideHint({ ...base, runeReply: { pressTime: 4, rows: 0 } })).toBe(false);
    expect(showTooWideHint({ ...base, runeReply: { pressTime: 5, rows: 0, diagnostic: "OpenCV could not be loaded" } })).toBe(false);
    expect(showTooWideHint({ ...base, trackRunes: false })).toBe(false);
  });
});

describe("regionKey", () => {
  it("compares regions by value", () => {
    expect(regionKey({ x: 1, y: 2, width: 3, height: 4 })).toBe(regionKey({ x: 1, y: 2, width: 3, height: 4 }));
    expect(regionKey(null)).toBeNull();
  });
});
