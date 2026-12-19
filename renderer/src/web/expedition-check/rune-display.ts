// How a row's runes are rendered: one tier chip per rune, in the recipe's order
// (the order of the rune icons on the game's row), on the price's own line.
//
// Only gilded runes propagate to later encounters, and a row may carry more
// than one: gilded chips get a gold ring. The rune's name is in the tooltip.

import type { ResolvedRune } from "./rune-value";

/** Chip colour per tier; a rune outside the tier list is dimmed. */
const TIER_CLASS: Record<string, string> = {
  "S+": "text-orange-300",
  "S": "text-green-400",
  "A": "text-sky-400",
  "B": "text-gray-300",
  "C": "text-gray-500",
};
const UNGRADED_CLASS = "text-gray-600";

export function chipText(rune: ResolvedRune): string {
  return rune.grade ?? "?";
}

export function chipClass(rune: ResolvedRune): string {
  const colour = (rune.grade && TIER_CLASS[rune.grade]) || UNGRADED_CLASS;
  return rune.carriesForward ? `${colour} rounded px-0.5 ring-1 ring-yellow-500` : `${colour} px-0.5`;
}

export function runeTitle(rune: ResolvedRune): string {
  const name = rune.runeId ?? "unidentified rune";
  // null is "vision did not read this slot", which must not pass for "plain".
  const cage = rune.carriesForward
    ? " - GILDED, propagates to later encounters"
    : rune.carriesForward === null
      ? " - gilding not read"
      : "";
  return `${name} (${rune.grade ?? "not in the tier list"})${cage}`;
}

/** One row as ExpeditionRow.vue renders it. Lives here rather than in that
 * component because `<script setup>` cannot export types. */
export interface ExpeditionRowData {
  quantity: number;
  displayName: string;
  priceText: string;
  runes: ResolvedRune[];
  /** Price is a button that triggers a manual trade lookup. */
  clickable?: boolean;
  /** A manual lookup for this row is queued or running. */
  loading?: boolean;
}
