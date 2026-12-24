import { describe, expect, it } from "vitest";
import en from "../../../public/data/en/app_i18n.json";
import fr from "../../../public/data/fr/app_i18n.json";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  MASTERS,
  MECHANICS,
  MODS,
  PROFILES,
  atlasIcon,
} from "@/web/farm-guide/profiles";

describe("the modifiers named in the farm guide", () => {
  it.each([
    ["en", en],
    ["fr", fr],
  ])("each have their own name in %s", (_lang, texts) => {
    const names: Record<string, string> = texts.farm_guide.mod;
    expect(Object.keys(names).sort()).toEqual(Object.keys(MODS).sort());
    expect(new Set(Object.values(names)).size).toBe(Object.keys(MODS).length);
  });

  it.each(PROFILES.map((p) => [p.id, p] as const))(
    "tell the tablets of %s apart",
    (_id, profile) => {
      const lines = profile.tablets.map((s) => `${s.name} ${s.must}`);
      expect(new Set(lines).size).toBe(lines.length);
    },
  );
});

describe("the farm guide's pictures", () => {
  const missing = (urls: string[]) =>
    urls.filter((u) => !existsSync(join(__dirname, "../../../public", u)));

  it("reaches every profile from exactly one icon", () => {
    expect(MECHANICS.flatMap((m) => m.profiles).sort()).toEqual(
      PROFILES.map((p) => p.id).sort(),
    );
  });

  it("only takes points its master has", () => {
    for (const { id, master } of PROFILES) {
      if (!master) continue;
      expect(MASTERS[master.name], id).toEqual(
        expect.arrayContaining(master.nodes),
      );
    }
  });

  it("ships every icon it shows", () => {
    expect(
      missing(
        [
          ...MECHANICS.map((m) => m.icon),
          ...PROFILES.flatMap((p) => p.biomes ?? []).map((b) => `${b}-biome`),
          ...Object.entries(MASTERS).flatMap(([name, points]) =>
            points.map((_, i) => `${name.toLowerCase()}-${i + 1}`),
          ),
        ].map(atlasIcon),
      ),
    ).toEqual([]);
  });
});
