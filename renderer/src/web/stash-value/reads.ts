// What one stash read says: the counts it gives a tab, the slots it could not read, and the
// slot an item copied from the game sits in. Pure functions.
import { CLIENT_STRINGS } from "@/assets/data";
import type { StashReadResult } from "@ipc/types";
import type { StashSnapshot } from "./history";

/** A tab's counts after a read. Unreadable slots keep their previous count. */
export function mergeCounts(
  read: StashReadResult,
  latest: StashSnapshot | undefined,
): { counts: Record<string, number>; approx: string[] } {
  const merged: Record<string, number> = {};
  const approx = new Set(latest?.approx);
  for (const s of read.slots) {
    // unreadable slots (covered or unrecognised digits) keep their previous count
    if (s.count === null) {
      merged[s.key] = latest?.counts[s.key] ?? 0;
      continue;
    }
    merged[s.key] = s.count;
    if (s.approx) approx.add(s.key);
    else approx.delete(s.key);
  }
  // empty slots are left out
  const counts = Object.fromEntries(
    Object.entries(merged).filter(([, n]) => n > 0),
  );
  return { counts, approx: [...approx] };
}

export interface MissedSlots {
  covered: number;
  unreadable: number;
}

/** Slots of a read that kept their previous count, by reason. */
export function countMissed(read: StashReadResult): MissedSlots {
  const missed = { covered: 0, unreadable: 0 };
  for (const s of read.slots) {
    if (s.count !== null) continue;
    if (s.unreadable) missed.unreadable++;
    else missed.covered++;
  }
  return missed;
}

/**
 * The unnamed slot under a point of the screen, if a copied item can be the one in it.
 *
 * The tab read last may no longer be open: an item checked on another tab lands over one of
 * its slots all the same. Only a stack whose size matches the count read in that slot fits.
 */
export function unnamedSlotAt(
  read: StashReadResult,
  px: number,
  py: number,
  clipboard: string,
) {
  const k = read.scale ?? 1; // cell size scales with the game window height
  const slot = read.slots.find(
    (s) =>
      px >= s.x + 4 * k &&
      px < s.x + 78 * k &&
      py >= s.y + 4 * k &&
      py < s.y + 78 * k,
  );
  if (!slot || slot.name) return null;
  const stack = stackSizeFromClipboard(clipboard);
  if (stack === null || !slot.count) return null;
  const fits = slot.approx
    ? stack >= slot.count && stack < slot.count + 100
    : stack === slot.count;
  return fits ? slot : null;
}

export function itemNameFromClipboard(text: string): string | null {
  const lines = text.split(/\r?\n/);
  const rarity = lines.findIndex((l) => l.startsWith("Rarity:"));
  if (rarity === -1 || rarity + 1 >= lines.length) return null;
  const name = lines[rarity + 1].trim();
  return name && !name.startsWith("--") ? name : null;
}

/** "Stack Size: 1,575/5,000" -> 1575; null for items that don't stack */
export function stackSizeFromClipboard(text: string): number | null {
  const prefix = CLIENT_STRINGS.STACK_SIZE;
  const line = text.split(/\r?\n/).find((l) => l.startsWith(prefix));
  if (!line) return null;
  // the thousands separator depends on the client's language
  const value = parseInt(line.slice(prefix.length).replace(/[^\d/]/g, ""), 10);
  return Number.isNaN(value) ? null : value;
}
