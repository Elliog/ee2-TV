import { describe, expect, it } from "vitest";
import { isPastThreshold, movedAnchor } from "@/web/overlay/background-drag";

describe("background drag", () => {
  it("moves the anchor by the drag, in % of the viewport, clamped", () => {
    expect(movedAnchor({ x: 10, y: 10 }, 100, -50, { w: 1000, h: 500 })).toEqual({ x: 20, y: 0 });
    expect(movedAnchor({ x: 95, y: 50 }, 200, 0, { w: 1000, h: 500 })).toEqual({ x: 100, y: 50 });
  });

  it("starts a drag only past the threshold", () => {
    expect(isPastThreshold(2, 2)).toBe(false);
    expect(isPastThreshold(3, 3)).toBe(true);
  });
});
