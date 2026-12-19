// Loading the two rune data files (public/data/expedition/, see its README.md),
// and naming each rune of a reward row with its tier.

import { slotsForStrip } from "./rune-slots";
import {
  resolveRecipe,
  type CombinationTable,
  type Combination,
} from "./rune-identity";

/** public/data/expedition/rune-tiers.json: tier -> rune ids. */
export interface RuneTiersFile {
  tiers: Record<string, string[]>;
}

/** A rune's tier ("S+", "S", ...), null when it is not in the list. */
export function runeGrade(tiers: RuneTiersFile | null, runeId: string | null): string | null {
  if (!runeId || !tiers) return null;
  for (const [grade, ids] of Object.entries(tiers.tiers)) {
    if (ids.includes(runeId)) return grade;
  }
  return null;
}

let combinationsPromise: Promise<CombinationTable> | null = null;
let tiersPromise: Promise<RuneTiersFile> | null = null;

async function fetchJson<T>(path: string, fallback: T, label: string): Promise<T> {
  try {
    const resp = await fetch(`${import.meta.env.BASE_URL}${path}`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return (await resp.json()) as T;
  } catch (e) {
    // Degrade rather than throw: without these files every rune simply reports
    // as unknown/unrated, which is a usable (if useless) state. Throwing here
    // would take the whole widget down, including the reward pricing that has
    // nothing to do with runes.
    console.error(`Failed to load ${label} - runes will show as unresolved.`, e);
    return fallback;
  }
}

/** The poe2db recipe table: reward name -> ordered rune list. Fetched once. */
export function loadCombinationTable(): Promise<CombinationTable> {
  combinationsPromise ??= fetchJson<CombinationTable>(
    "data/expedition/rune-combinations.json",
    { combinations: [] },
    "rune-combinations.json",
  );
  return combinationsPromise;
}

/** The rune tier list. Fetched once. */
export function loadRuneTiers(): Promise<RuneTiersFile> {
  tiersPromise ??= fetchJson<RuneTiersFile>("data/expedition/rune-tiers.json", { tiers: {} }, "rune-tiers.json");
  return tiersPromise;
}

export interface ResolvedRune {
  index: number;
  /** Always a recipe rune from resolveRowRunes: an ambiguous or unmatched row returns no
   * runes at all (name-first), so null is not produced; the type keeps it for callers
   * that build a rune of their own. */
  runeId: string | null;
  /** tier list grade ("S+", "S", ...), null when unrated */
  grade: string | null;
  /** this slot propagates to every later encounter in the chain; null when
   * vision did not confirm it (no strip, or a strip that could not be read for
   * this recipe's slot count). Null is "unknown", never "not gilded". */
  carriesForward: boolean | null;
}

/** What resolveRowRunes needs of a detected strip: its cells' gilding and frame, and the gold profile. */
export interface RowStrip {
  cells: Array<{ carriesForward: boolean; x?: number }>;
  /** band height, fraction of the region's height */
  height?: number;
  /** gold column profile over the strip; see rune-slots.ts */
  strip?: { x: number; width: number; goldProfile: number[] };
}

/** Median spacing of the cells' left edges (fraction of the region's width); undefined with fewer than 2 cells with an x. */
function detectedCellPitch(cells: RowStrip["cells"]): number | undefined {
  const xs = cells.map((c) => c.x).filter((x): x is number => x !== undefined);
  if (xs.length < 2) return undefined;
  const gaps = xs.slice(1).map((x, i) => x - xs[i]).sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}

/**
 * Names every rune of the recipe the reward text selects, with its tier.
 *
 * Name-first: the TEXT picks the recipe (resolveRecipe), so names show whenever
 * the text resolves, with or without vision. The strip only contributes (a) its
 * cell count as a tie-break between recipes the text cannot separate, and (b) the
 * per-slot gilding. When its cell count equals the recipe's the cells are paired
 * with slots. With a different count they cannot be, so the strip's gold profile
 * is cut into the recipe's N equal slots instead (rune-slots.ts); gilding is null
 * (unknown) for a slot the profile cannot call, or for every slot when there is
 * no profile or the pitch is implausible - never shifted onto the wrong rune.
 * `regionAspect` is the capture region's width over its height in pixels.
 *
 * Lists EVERY slot, not just the gilded one: a player can see the cage perfectly
 * well themselves, what they cannot do at a glance is name the rune inside it.
 * An ambiguous or unmatched text gives no runes at all, never a guess.
 */
export function resolveRowRunes(
  table: CombinationTable,
  tiers: RuneTiersFile | null,
  rewardText: string,
  strip: RowStrip | null,
  regionAspect?: number,
): ResolvedRune[] {
  const cells = strip?.cells ?? [];
  const found = resolveRecipe(table, rewardText, cells.length > 0 ? cells.length : undefined);
  if (found.status !== "resolved") return [];
  const slots = found.recipe.runes;
  const aligned = cells.length === slots.length;
  // With a different cell count the strip's extent is checked against its own
  // cells' pitch (see CELL_PITCH_TOLERANCE); fewer than 2 cells cannot give one,
  // so such a strip is not cut at all (a one-cell strip of a 2-rune recipe would
  // otherwise be cut into shifted slots).
  const cellPitch = aligned ? undefined : detectedCellPitch(cells);
  const profileSlots =
    strip?.strip && strip.height !== undefined && regionAspect !== undefined &&
    (aligned || cellPitch !== undefined)
      ? slotsForStrip({ ...strip.strip, height: strip.height }, slots.length, regionAspect, cellPitch)
      : null;
  // Counts agree: gilded when the cells OR the gold profile say so, else the
  // cells' answer. Replay gildRight (own / RS / TOTAL of 90 / 75 / 165): cells
  // only 82 / 45 / 127, profile only 81 / 51 / 132, either 82 / 51 / 133 (README).
  const gilding = (index: number): boolean | null => {
    if (!aligned) return profileSlots ? profileSlots[index].gilded : null;
    const cell = cells[index].carriesForward;
    return profileSlots?.[index].gilded === true ? true : cell;
  };
  return slots.map((runeId, index) => {
    return {
      index,
      runeId,
      grade: runeGrade(tiers, runeId),
      carriesForward: gilding(index),
    };
  });
}

/**
 * The widget's per-row entry point, kept pure so "off means off" is testable:
 * with `trackRunes` unset nothing is resolved and the table is not touched.
 * `table` is null while the data is still loading.
 */
export function runesForRewardRow(
  trackRunes: boolean,
  table: CombinationTable | null,
  tiers: RuneTiersFile | null,
  rewardText: string,
  strip: RowStrip | null,
  regionAspect?: number,
): ResolvedRune[] {
  if (!trackRunes || !table) return [];
  return resolveRowRunes(table, tiers, rewardText, strip, regionAspect);
}

export type { CombinationTable, Combination };
