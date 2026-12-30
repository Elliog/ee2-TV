import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { atlasPoints, chooseOption, treeViews } from "@/web/farm-guide/atlas";
import { ATLAS_PASSIVES, passiveIcon } from "@/web/farm-guide/atlas-tree";
import { PROFILES } from "@/web/farm-guide/profiles";

const ritual = PROFILES.find((p) => p.id === "ritual")!;
const pathOf = (choices = {}) =>
  atlasPoints(ritual, choices).find((p) => p.name === "The Chosen Path")!;

describe("the option of an atlas passive", () => {
  it("is the guide's until the player picks another", () => {
    expect(pathOf()).toMatchObject({ option: 4, guide: 4 });
    const mine = chooseOption(ritual, {}, "The Chosen Path", 5);
    expect(pathOf(mine)).toMatchObject({ option: 5, guide: 4 });
  });

  it("follows the guide again once its option is picked back", () => {
    const mine = chooseOption(ritual, {}, "The Chosen Path", 5);
    expect(chooseOption(ritual, mine, "The Chosen Path", 4)).toEqual({});
  });

  it("leaves the player's other picks alone", () => {
    const first = chooseOption(ritual, {}, "Nemesis Rising", 3);
    const both = chooseOption(ritual, first, "The Chosen Path", 5);
    expect(both).toEqual({ "Nemesis Rising": 3, "The Chosen Path": 5 });
  });

  it("can be picked where the guide's is not known for sure", () => {
    const abyss = PROFILES.find((p) => p.id === "abyss_low")!;
    const name = "Lord of the Pit";
    const of = (choices: Record<string, number>) =>
      atlasPoints(abyss, choices).find((p) => p.name === name)!.option;
    expect(of({})).toBeNull();
    expect(of(chooseOption(abyss, {}, name, 3))).toBe(3);
  });
});

describe("the maps of the atlas", () => {
  it.each(PROFILES.map((p) => [p.id, p] as const))(
    "show every passive of %s, inside and apart from each other",
    (_id, profile) => {
      const views = treeViews(atlasPoints(profile, {}));
      const shown = views.flatMap((v) => v.points.map((p) => p.name));
      expect(shown.sort()).toEqual(profile.atlas.map(([n]) => n).sort());
      for (const { width, height, points } of views) {
        for (const p of points) {
          expect(p.left).toBeGreaterThanOrEqual(20);
          expect(p.left).toBeLessThanOrEqual(width - 20);
          expect(p.top).toBeGreaterThanOrEqual(20);
          expect(p.top).toBeLessThanOrEqual(height - 20);
          for (const q of points) {
            if (p === q) continue;
            expect(Math.hypot(p.left - q.left, p.top - q.top)).toBeGreaterThan(
              40,
            );
          }
        }
      }
    },
  );

  it("only have options and pictures that exist", () => {
    for (const [name, option] of PROFILES.flatMap((p) => p.atlas)) {
      const { options } = ATLAS_PASSIVES[name];
      if (option !== null) expect(options[option - 1], name).toBeDefined();
      const file = join(__dirname, "../../../public", passiveIcon(name));
      expect(existsSync(file), name).toBe(true);
    }
  });
});
