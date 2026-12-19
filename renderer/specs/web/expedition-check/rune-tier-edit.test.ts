import { describe, expect, it } from "vitest";
import { applyGrades, parseTierListText } from "@/web/expedition-check/rune-tiers";
import { runeVerdict, type RuneRatingsFile } from "@/web/expedition-check/rune-value";

const IDS = ["opulent", "power", "death", "time", "sky", "moon", "bait"];

describe("parseTierListText", () => {
  it("reads a copied poe2mt page", () => {
    const page = [
      "Expedition Runes Tier List",
      "S+",
      "Opulent",
      "Monsters get higher rarity, so you face more magic and rare enemies.",
      "S",
      "Power",
      "Death",
      "A",
      "Time",
      "B",
      "Sky",
      "C",
      "Moon",
      "S+",
      "S",
      "Home",
      "Tools",
    ].join("\n");
    expect(parseTierListText(page, IDS)).toEqual({
      opulent: "S+",
      power: "S",
      death: "S",
      time: "A",
      sky: "B",
      moon: "C",
    });
  });

  it("reads 'S+ Opulent' lines and ignores runes before any tier", () => {
    expect(parseTierListText("Opulent\nS+ Opulent\nA Time\r\nc tier\nMoon", IDS)).toEqual({
      opulent: "S+",
      time: "A",
      moon: "C",
    });
  });
});

describe("applyGrades", () => {
  const file: RuneRatingsFile = {
    runes: [
      { id: "opulent", grade: "S+", rating: "great" },
      { id: "time", grade: "A", rating: "good" },
    ],
  };
  it("overrides, adds and clears grades", () => {
    const out = applyGrades(file, { opulent: "B", sky: "S", time: "" });
    expect(runeVerdict(out, "opulent")).toMatchObject({ grade: "B", rating: "neutral" });
    expect(runeVerdict(out, "sky")).toMatchObject({ grade: "S", rating: "good" });
    expect(runeVerdict(out, "time")).toMatchObject({ grade: null });
    expect(applyGrades(file, {})).toBe(file);
  });
});
