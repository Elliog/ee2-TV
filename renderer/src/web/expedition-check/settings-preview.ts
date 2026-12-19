import type { ResolvedRune } from "./rune-value";
import type { ExpeditionRowData } from "./rune-display";

// Sample rows for the settings previews. Built from real captures so the
// previews show situations that actually occur, and chosen to cover the three
// cases that are easy to confuse:
//   1. a gilded S+ rune  -> loudest signal
//   2. a row with TWO gilded runes (S and A): a row can have more than one
//   3. an S+ rune that is NOT gilded -> dimmed, because it will not propagate
// The three prices differ, so By rank and Plain look different in their cards.
// Only the data is fake; the rendering is the widget's own component.
const RATING_OF: Record<string, ResolvedRune["rating"]> = {
  "S+": "great",
  "S": "good",
  "A": "good",
  "B": "neutral",
  "C": "neutral",
};

// Grades as in public/data/expedition/rune-ratings.json.
function rune(index: number, runeId: string, grade: string, carriesForward = false): ResolvedRune {
  return { index, runeId, rating: RATING_OF[grade], grade, why: null, carriesForward, tier: "none" };
}

export const PREVIEW_ROWS: Array<{ row: ExpeditionRowData; priceClass: string }> = [
  {
    priceClass: "text-red-400",
    row: {
      quantity: 1,
      displayName: "ancient rune of witchcraft",
      priceText: "3.8 exalted",
      runes: [
        rune(0, "arcane", "C"),
        rune(1, "bloodletting", "C"),
        rune(2, "celestial", "C"),
        rune(3, "opulent", "S+", true),
      ],
    },
  },
  {
    priceClass: "text-green-400",
    row: {
      quantity: 1,
      displayName: "rune of wisdom",
      priceText: "51 exalted",
      runes: [
        rune(0, "time", "A"),
        rune(1, "ward", "B"),
        rune(2, "bond", "S", true),
        rune(3, "sky", "B"),
        rune(4, "oath", "A", true),
      ],
    },
  },
  {
    priceClass: "text-yellow-400",
    row: {
      quantity: 1,
      displayName: "rune of reach",
      priceText: "13 exalted",
      runes: [
        rune(0, "arcane", "C"),
        rune(1, "momentum", "C"),
        rune(2, "opulent", "S+"),
        rune(3, "vision", "C"),
      ],
    },
  },
];
