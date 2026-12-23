import { describe, expect, it } from "vitest";
import { ensureTvWidgets, TV_WIDGETS } from "@/web/tv-widgets";
import type { Config } from "@/web/Config";

const w = (wmId: number, wmType: string) => ({
  wmId,
  wmType,
  wmTitle: "",
  wmWants: "hide" as const,
  wmZorder: null,
  wmFlags: [],
});

describe("ensureTvWidgets", () => {
  it("adds each TV widget once", () => {
    const config = { widgets: [w(1, "menu")] } as unknown as Config;
    ensureTvWidgets(config);
    ensureTvWidgets(config);
    expect(config.widgets.map((x) => [x.wmId, x.wmType])).toEqual([[1, "menu"], ...TV_WIDGETS.map((t, i) => [i + 2, t])]);
  });

  it("keeps the oldest copy", () => {
    const config = {
      widgets: [w(7, "market-prices"), w(4, "market-prices"), w(8, "army-check"), w(9, "expedition-check"), w(10, "craft-check"), w(11, "farm-guide"), w(12, "stash-value")],
    } as unknown as Config;
    ensureTvWidgets(config);
    expect(config.widgets.map((x) => x.wmId)).toEqual([4, 8, 9, 10, 11, 12]);
  });

  it("titles untitled TV widgets with their icon, keeps user titles", () => {
    const config = { widgets: [w(1, "market-prices"), { ...w(2, "army-check"), wmTitle: "Mine" }] } as unknown as Config;
    ensureTvWidgets(config);
    expect(config.widgets.map((x) => x.wmTitle)).toEqual(["{icon=fa-coins}", "Mine", "{icon=fa-route}", "{icon=fa-hammer}", "{icon=fa-map}", "{icon=fa-sack-dollar}"]);
  });
});
