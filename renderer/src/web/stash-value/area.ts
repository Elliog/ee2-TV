// The marked area of a normal stash tab: which item the player keeps in each of its cells.
import type { StashReadResult } from "@ipc/types";
import { AREA_TAB } from "@ipc/stash-tab-types";
import { areaKey } from "@ipc/stash-area";

/** Item kept in each cell, in reading order; null: anything, named by price-checking it. */
export type AreaItems = Array<string | null>;

/** The league's crafting currencies have no special tab. One row per group, by tier. */
export const DEFAULT_AREA_ITEMS: AreaItems = [
  "Sanguar Thread",
  "Scarlet Hide",
  "Incurable Hide",
  "Undying Hide",
  "Bloodvial of Komaki",
  "Raw Bloodstone",
  "Sanguar Resin",
  "Crimson Iron",
  "Sanguine Iron",
  "Sovereign Iron",
  "Bloodvial of Rithva",
  "Bloodvial of Eldra",
  "Sanguar Oil",
  "Vermilion Gold",
  "Auric Gold",
  "Eternal Gold",
  "Bloodvial of Sevira",
  null,
];

/** Name the cells of an area read; reads of special tabs are returned as they are. */
export function nameAreaSlots(
  read: StashReadResult,
  items: AreaItems,
): StashReadResult {
  if (read.tab !== AREA_TAB) return read;
  const names = new Map(items.map((name, i) => [areaKey(i), name]));
  return {
    ...read,
    slots: read.slots.map((s) => ({ ...s, name: names.get(s.key) ?? null })),
  };
}
