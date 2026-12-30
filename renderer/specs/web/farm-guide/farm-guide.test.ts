import { readFileSync } from "fs";
import { resolve } from "path";
import { describe, expect, it } from "vitest";
import {
  atLeast,
  gradeItem,
  hasBest,
  MAX_SEARCH,
  tabletSearch,
  waystoneSearch,
} from "@/web/farm-guide/match";
import { MECHANICS, MODS, PROFILES } from "@/web/farm-guide/profiles";
import { Map8Mod } from "../../Parser/items";

const json = (lang: string) =>
  JSON.parse(
    readFileSync(
      resolve(__dirname, `../../../public/data/${lang}/app_i18n.json`),
      "utf8",
    ),
  ).farm_guide;
const byId = (id: string) => PROFILES.find((p) => p.id === id)!;
const grade = (id: string, text: string) =>
  gradeItem(byId(id), byId(id).waystone.min, text);

const tablet = (base: string, mods: string[], rarity = "Magic", name = "") =>
  `Item Class: Tablet\nRarity: ${rarity}\n${name && name + "\n"}${base}\n--------\n10 uses remaining\n--------\n${mods.join("\n")}\n`;

describe("atLeast", () => {
  it.each([1, 9, 10, 11, 15, 20, 25, 29, 30, 45, 99, 100, 105])("%i", (min) => {
    const re = new RegExp(`^${atLeast(min)}$`);
    for (let n = 0; n < 1000; n++) {
      const reach = n < 10 ** (String(min).length + 1);
      if (reach) expect([n, re.test(String(n))]).toEqual([n, n >= min]);
    }
  });
});

describe("searches", () => {
  const all = PROFILES.flatMap((p) => [
    waystoneSearch(p, {
      effectiveness: 25,
      monsterRarity: 25,
      packSize: 25,
      dropChance: 105,
    }),
    waystoneSearch(p, p.waystone.min),
    ...p.tablets.flatMap((s) => [
      tabletSearch(s, false),
      tabletSearch(s, true),
    ]),
  ]);

  it("fit in the game's search box", () => {
    for (const s of all) expect(s.length, s).toBeLessThanOrEqual(MAX_SEARCH);
  });

  it("each modifier fragment is found in the game's own texts", () => {
    const stats = readFileSync(
      resolve(__dirname, "../../../public/data/en/stats.ndjson"),
      "utf8",
    );
    const texts = [
      ...stats.matchAll(/"(?:string|ref)": ?"((?:[^"\\]|\\.)*)"/g),
    ].map((m) => m[1]);
    for (const [mod, re] of Object.entries(MODS)) {
      expect(
        texts.some((s) => new RegExp(re, "i").test(s)),
        mod,
      ).toBe(true);
    }
  });
});

describe("gradeItem", () => {
  const depths =
    "Abysses in Map have 14(10-20)% increased chance to lead to an Abyssal Depths";
  const rares = "Map has 30(25-35)% increased number of Rare Monsters";
  const rarity = "Map has 18(15-20)% increased Monster Rarity";
  const eff = "Monsters have 12(10-15)% increased Effectiveness";

  it("reads a real waystone", () => {
    expect(grade("abyss_low", Map8Mod.rawText)).toBe("best");
    expect(grade("abyss_mid", Map8Mod.rawText)).toBe(null);
    expect(grade("tablets", Map8Mod.rawText)).toBe(null);
    expect(grade("temple", Map8Mod.rawText)).toBe("ok");
  });

  it("follows the user's own minimums", () => {
    expect(
      gradeItem(byId("abyss_low"), { effectiveness: 27 }, Map8Mod.rawText),
    ).toBe(null);
  });

  it("asks for the needed modifiers, then a bonus", () => {
    expect(grade("abyss_low", tablet("Abyss Tablet", [depths]))).toBe("ok");
    expect(grade("abyss_low", tablet("Abyss Tablet", [depths, rares]))).toBe(
      "best",
    );
    expect(grade("abyss_mid", tablet("Abyss Tablet", [rares]))).toBe(null);
    expect(grade("abyss_mid", tablet("Abyss Tablet", [rares, rarity]))).toBe(
      "ok",
    );
    expect(grade("abyss_low", tablet("Breach Tablet", [depths, rares]))).toBe(
      null,
    );
  });

  it("does not take Breach effectiveness for monster effectiveness", () => {
    const wsq = "35(30-40)% increased Quantity of Waystones found in Map";
    expect(grade("tablets", tablet("Irradiated Tablet", [wsq, eff]))).toBe(
      "ok",
    );
    expect(
      grade(
        "tablets",
        tablet("Irradiated Tablet", [
          wsq,
          "12% increased Effectiveness of Rare Breach Monsters in Map",
        ]),
      ),
    ).toBe(null);
  });

  it("knows the unique tablets by name", () => {
    const text = tablet(
      "Ritual Tablet",
      ["Can Reroll Favours at Ritual Altars in your Maps twice as many times"],
      "Unique",
      "Freedom of Faith",
    );
    expect(grade("ritual", text)).toBe("best");
    expect(grade("abyss_high", text)).toBe(null);
  });

  describe("Ritual, by budget", () => {
    const omens =
      "Ritual Favours in Map have 64(35-70)% increased chance to be Omens";
    const sacrificed =
      "Monsters Sacrificed at Ritual Altars in Map grant 26% increased Tribute";
    const reroll =
      "Rerolling Favours at Ritual Altars in Map costs 29% reduced Tribute";
    const defer =
      "Deferring Favours at Ritual Altars in Map costs 20% reduced Tribute";
    const extra =
      "Ritual Altars in Map allow rerolling Favours an additional time";

    it.each([
      // the tablet's modifiers, then its grade: low, medium, high budget
      [[omens], "ok", null, null],
      [[reroll], "ok", null, null],
      [[sacrificed], null, null, null],
      [[reroll, sacrificed], "best", null, null],
      [[defer, sacrificed], "best", null, null],
      [[omens, sacrificed], "best", "best", "best"],
      [[omens, reroll], "best", "best", null],
      [[extra], null, null, "ok"],
      [[extra, omens], "ok", null, "best"],
    ])("%j", (mods, low, medium, high) => {
      const text = tablet("Ritual Tablet", mods);
      expect(
        ["ritual_low", "ritual", "ritual_high"].map((id) => grade(id, text)),
      ).toEqual([low, medium, high]);
    });

    it("takes a fourth tablet only on the high budget", () => {
      const count = (id: string) =>
        byId(id).tablets.reduce((sum, slot) => sum + slot.count, 0);
      expect(["ritual_low", "ritual", "ritual_high"].map(count)).toEqual([
        3, 3, 4,
      ]);
    });
  });

  it("a slot without a need has a single search", () => {
    expect(byId("expedition_easy").tablets.map(hasBest)).toEqual([false]);
  });
});

it.each(["en", "fr"])("%s has a text for each profile", (lang) => {
  const ids = PROFILES.map((p) => p.id).sort();
  for (const part of ["profile", "where_to", "tips"])
    expect(Object.keys(json(lang)[part]).sort()).toEqual(ids);
  const variants = MECHANICS.flatMap((m) =>
    m.profiles.length > 1 ? m.profiles : [],
  ).sort();
  expect(Object.keys(json(lang).variant).sort()).toEqual(variants);
  expect(JSON.stringify(json(lang))).not.toMatch(/[@|]/);
});
