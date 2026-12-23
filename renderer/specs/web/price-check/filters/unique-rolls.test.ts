import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init, STAT_BY_REF_V2 } from "@/assets/data";
import { parseClipboard, type ParsedItem } from "@/parser";
import { initUiModFilters } from "@/web/price-check/filters/create-stat-filters";
import {
  itemQuality,
  rollQuality,
  type ValuedRolls,
} from "@/web/price-check/filters/unique-rolls";
import { UniqueItem } from "@specs/Parser/items";

const { uniques } = JSON.parse(
  readFileSync("public/data/unique-rolls.json", "utf8"),
) as { uniques: ValuedRolls };

describe("unique roll quality", () => {
  let item: ParsedItem;
  let filters: ReturnType<typeof initUiModFilters>;
  const ES = "#% increased Energy Shield";
  const RES = "#% to Lightning Resistance";

  beforeAll(async () => {
    setupTests();
    await init("en");
    item = parseClipboard(UniqueItem.rawText)._unsafeUnwrap();
    filters = initUiModFilters(item, {
      searchStatRange: 10,
      defaultAllSelected: false,
    });
  });
  const quality = (rolls: ValuedRolls, ref: string) =>
    rollQuality(
      rolls,
      item,
      filters.find((f) => f.statRef === ref)!,
    );

  it("places a roll in its range and skips fixed modifiers", () => {
    expect(quality({}, ES)).toMatchObject({ percent: 30, level: "plain" });
    expect(quality({}, RES)?.percent).toBe(60);
    expect(quality({}, "#% to Maximum Lightning Resistance")).toBeNull();
    expect(itemQuality({}, item, filters)).toEqual({ all: 45, valued: null });
  });

  it("grades with the thresholds, unless the range has moved since", () => {
    const at = (good: number, great: number) =>
      quality(
        {
          "The Eternal Spark": [{ ref: RES, key: true, good, great, why: "" }],
        },
        RES,
      )?.level;
    expect(at(24, 26)).toBe("great");
    expect(at(25, 28)).toBe("good");
    expect(at(27, 28)).toBe("plain");
    expect(at(5, 10)).toBe("plain"); // outside 20-30
  });

  it("follows a modifier summed in a pseudo", () => {
    const ring = parseClipboard(
      `Item Class: Rings
Rarity: Unique
Dream Fragments
Sapphire Ring
--------
Item Level: 81
--------
{ Unique Modifier — Elemental, Cold, Resistance }
+25(20-40)% to Cold Resistance
`,
    )._unsafeUnwrap();
    const [res] = initUiModFilters(ring, {
      searchStatRange: 10,
      defaultAllSelected: false,
    });
    const why = "cap";
    const known = {
      "Dream Fragments": [
        { ref: "#% to Cold Resistance", good: 22, great: 24, why },
      ],
    };
    expect(rollQuality(known, ring, res)).toMatchObject({
      percent: 25,
      level: "plain",
      valued: { why },
    });
  });

  it("names modifiers the app knows", () => {
    const refs = Object.values(uniques).flatMap((l) => l.map((r) => r.ref));
    expect(refs.length).toBeGreaterThan(50);
    expect(refs.filter((r) => !STAT_BY_REF_V2(r))).toEqual([]);
  });
});
