import { describe, expect, it, vi } from "vitest";
import type { StashReadResult } from "@ipc/types";
import type { StashHistoryData } from "@/web/stash-value/history";
import { nextLabelChange, span, tabLabel } from "@/web/stash-value/labels";
import { mergeLegacy } from "@/web/stash-value/legacy";
import {
  countMissed,
  itemNameFromClipboard,
  mergeCounts,
  stackSizeFromClipboard,
  unnamedSlotAt,
} from "@/web/stash-value/reads";

vi.mock("@/assets/data", () => ({
  CLIENT_STRINGS: { STACK_SIZE: "Stack Size: " },
}));

type Slot = StashReadResult["slots"][number];
const slot = (key: string, count: number | null, more: Partial<Slot> = {}) =>
  ({ key, x: 100, y: 50, name: null, count, approx: false, ...more }) as Slot;
const read = (...slots: Slot[]) =>
  ({ tab: "currency", scale: 1, slots }) as StashReadResult;
const copied = (name: string, stack: string) =>
  `Item Class: Stackable Currency\r\nRarity: Currency\r\n${name}\r\n--------\r\nStack Size: ${stack}/5,000\r\n`;

describe("a stash read", () => {
  it("keeps the previous count of a slot it could not read, and drops empty ones", () => {
    const latest = { at: 1, counts: { a: 7, b: 3, c: 9 }, approx: ["a", "c"] };
    const merged = mergeCounts(
      read(
        slot("a", null),
        slot("b", 0),
        slot("c", 4),
        slot("d", 19000, { approx: true }),
        slot("e", null),
      ),
      latest,
    );
    expect(merged.counts).toEqual({ a: 7, c: 4, d: 19000 });
    expect(merged.approx.sort()).toEqual(["a", "d"]);
  });

  it("tells covered slots from unreadable ones", () => {
    expect(
      countMissed(
        read(
          slot("a", null),
          slot("b", null, { unreadable: true }),
          slot("c", 1),
        ),
      ),
    ).toEqual({ covered: 1, unreadable: 1 });
  });
});

describe("naming a slot from a copied item", () => {
  const at = (s: Slot, stack: string, px = 130, py = 70) =>
    unnamedSlotAt(read(s), px, py, copied("Orb", stack))?.key ?? null;

  it("needs an unnamed slot under the cursor holding that stack", () => {
    expect(at(slot("x", 1575), "1,575")).toBe("x");
    expect(at(slot("x", 1575), "1,574")).toBeNull();
    expect(at(slot("x", 1575), "1,575", 300)).toBeNull();
    expect(at(slot("x", 1575, { name: "Known" }), "1,575")).toBeNull();
  });

  it("accepts any stack an abbreviated count can stand for", () => {
    const s = slot("x", 1500, { approx: true });
    expect(at(s, "1,599")).toBe("x");
    expect(at(s, "1,600")).toBeNull();
  });

  it("reads the name and the stack size", () => {
    expect(itemNameFromClipboard(copied("Orb", "3"))).toBe("Orb");
    expect(itemNameFromClipboard("nothing")).toBeNull();
    expect(stackSizeFromClipboard(copied("Orb", "12 345"))).toBe(12345);
    expect(stackSizeFromClipboard("Rarity: Unique")).toBeNull();
  });
});

describe("snapshots kept in the config by old versions", () => {
  it("are merged into the history without duplicating or overriding it", () => {
    const data = {
      names: { currency: { a: "Kept" } },
      history: { currency: [{ at: 20, counts: { a: 2 } }] },
      sessions: [],
    } as unknown as StashHistoryData;
    const one = (at: number, count: number) => ({
      at,
      slots: { a: { name: "Old", count } },
    });
    expect(
      mergeLegacy(data, { history: { currency: [one(10, 1), one(20, 99)] } }),
    ).toBe(true);
    expect(data.history.currency).toEqual([
      { at: 10, counts: { a: 1 } },
      { at: 20, counts: { a: 2 } },
    ]);
    expect(data.names.currency.a).toBe("Kept");
    expect(mergeLegacy(data, {})).toBe(false);
  });
});

describe("labels", () => {
  it("next change when the unit shown moves on", () => {
    expect(nextLabelChange(0, 1000)).toBe(5000);
    expect(nextLabelChange(0, 7500)).toBe(8000);
    expect(nextLabelChange(0, 90_000)).toBe(120_000);
    expect(nextLabelChange(0, 3 * 3_600_000)).toBe(4 * 3_600_000);
  });

  it("write durations and tab names", () => {
    expect([span(40_000), span(45 * 60_000), span(150 * 60_000)]).toEqual([
      "40 s",
      "45 min",
      "2.5 h",
    ]);
    expect(tabLabel("socketables_soulcores")).toBe("Soulcores");
  });
});
