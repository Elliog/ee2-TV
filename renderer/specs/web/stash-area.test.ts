import { describe, expect, it } from "vitest";
import { AREA_TAB } from "@ipc/stash-tab-types";
import { AREA_COLS, AREA_PITCH, AREA_ROWS, areaKey } from "@ipc/stash-area";
import type { StashReadResult } from "@ipc/types";
import { DEFAULT_AREA_ITEMS, nameAreaSlots } from "@/web/stash-value/area";
import { findAreaCells } from "../../../main/src/vision/stash/stash-area";

const SCALE = 0.75;
const ORIGIN = { x: 20, y: 160 };

/** A 1080p-tall window with a normal tab's grid lines; `cover` paints over a rectangle. */
function screen(cover?: [number, number, number, number]) {
  const [width, height] = [700, 1080];
  const data = Buffer.alloc(width * height * 4, 10);
  const paint = (x: number, y: number, v: number) =>
    data.fill(v, (y * width + x) * 4, (y * width + x) * 4 + 4);
  const at = (o: number, i: number) => Math.floor((o + i * AREA_PITCH) * SCALE);
  for (let i = 1; i < 12; i++) {
    for (let k = at(0, 0); k < at(0, 12); k++) {
      paint(at(ORIGIN.x, i), at(ORIGIN.y, 0) + k, 40);
      paint(at(ORIGIN.x, 0) + k, at(ORIGIN.y, i), 40);
    }
  }
  if (cover) {
    const [x0, y0, x1, y1] = cover;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) paint(x, y, 10);
  }
  return { width, height, data };
}

describe("stash area", () => {
  it("has an item choice for every cell", () => {
    expect(DEFAULT_AREA_ITEMS).toHaveLength(AREA_COLS * AREA_ROWS);
  });

  it("snaps a roughly placed area to the grid", () => {
    for (const [dx, dy] of [[0, 0], [30, -30], [-30, 30]]) {
      const mark = { x: ORIGIN.x + dx, y: ORIGIN.y + dy };
      const cells = findAreaCells(screen(), mark, SCALE)!;
      expect(cells.every((c) => c.visible)).toBe(true);
      expect(Math.abs(cells[0].x - ORIGIN.x)).toBeLessThan(2);
      expect(Math.abs(cells[0].y - ORIGIN.y)).toBeLessThan(2);
    }
  });

  it("does not read covered cells", () => {
    // over the counts of the first two cells, not over their right and bottom lines
    const cells = findAreaCells(screen([0, 100, 110, 165]), ORIGIN, SCALE)!;
    expect(cells.map((c) => c.visible).indexOf(true)).toBe(2);
  });

  it("finds nothing where no grid is", () => {
    const blank = { ...screen(), data: Buffer.alloc(700 * 1080 * 4, 10) };
    expect(findAreaCells(blank, ORIGIN, SCALE)).toBeNull();
  });

  it("names the cells of an area read only", () => {
    const read = (tab: string) =>
      ({
        tab,
        slots: [0, 7].map((i) => ({ key: areaKey(i), name: null, count: 1 })),
      }) as unknown as StashReadResult;
    const names = (tab: string) =>
      nameAreaSlots(read(tab), DEFAULT_AREA_ITEMS).slots.map((s) => s.name);
    expect(names(AREA_TAB)).toEqual(["Sanguar Thread", "Crimson Iron"]);
    expect(names("currency")).toEqual([null, null]);
  });
});
