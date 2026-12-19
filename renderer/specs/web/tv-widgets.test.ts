import { describe, expect, it } from "vitest";
import { ensureTvWidgets } from "@/web/tv-widgets";
import type { Config } from "@/web/Config";

const w = (wmId: number, wmType: string, extra: object = {}) => ({
  wmId,
  wmType,
  wmTitle: "",
  wmWants: "hide" as const,
  wmZorder: null,
  wmFlags: [],
  ...extra,
});

describe("ensureTvWidgets", () => {
  it("adds the battle and market widgets once", () => {
    const config = { widgets: [w(1, "menu")] } as unknown as Config;
    ensureTvWidgets(config);
    ensureTvWidgets(config);
    expect(config.widgets.map((x) => [x.wmId, x.wmType])).toEqual([
      [1, "menu"],
      [2, "army-check"],
      [3, "market-prices"],
    ]);
  });

  it("folds extra market widgets into the first", () => {
    const config = {
      widgets: [
        w(4, "market-prices", { favorites: ["Divine Orb"], hotkey: null }),
        w(7, "market-prices", { favorites: ["Mirror of Kalandra", "Divine Orb"], hotkey: "F5" }),
        w(8, "army-check"),
      ],
    } as unknown as Config;
    ensureTvWidgets(config);
    const markets = config.widgets.filter((x) => x.wmType === "market-prices");
    expect(markets).toHaveLength(1);
    expect(markets[0]).toMatchObject({ wmId: 4, favorites: ["Divine Orb", "Mirror of Kalandra"], hotkey: "F5" });
  });
});
