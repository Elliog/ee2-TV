// Which troop stands in each cell of a battle window.
//
// Campaign and castle battles are fixed in the game data, and their count
// sequences are unique, so the counts alone name the mission and every troop.
// Endgame battles and the reserve are recognised by portrait: the game's own
// art (shipped as features in conquerors.json) plus portraits the user
// labelled.
import type { ConquerorsData, Mission, Troop } from "./data";
import type { CountCell } from "./parse";
import type { EnemyStack } from "./recommend";

export interface PortraitSample {
  troop: string;
  feature: number[];
}

/**
 * Max RMS colour difference (0..1) for a portrait to count as the same troop.
 * Screen vs game art measured 0.03-0.105 on 1.0 captures; the next nearest
 * troop sat at 0.1 or more above.
 */
export const PORTRAIT_THRESHOLD = 0.12;
export const MAX_SAMPLES = 400;

function rowCounts(cells: Array<{ row: string; count: number; x: number }>, row: string) {
  return cells
    .filter((c) => c.row === row)
    .sort((a, b) => a.x - b.x)
    .map((c) => c.count);
}

/** Fixed mission whose enemy counts, row by row in reading order, equal the capture's. */
export function matchMission(cells: CountCell[], missions: Mission[]): Mission | null {
  const seen = cells.map((c) => ({ row: c.row, count: c.count, x: c.label.x }));
  const front = rowCounts(seen, "front").join(",");
  const back = rowCounts(seen, "back").join(",");
  for (const m of missions) {
    if (!m.enemies.length) continue;
    const known = m.enemies.map((e) => ({ row: e.row, count: e.count, x: e.column }));
    if (rowCounts(known, "front").join(",") === front && rowCounts(known, "back").join(",") === back) {
      return m;
    }
  }
  return null;
}

/** Cells of a matched mission, with the data's columns and troops. */
export function missionStacks(cells: CountCell[], mission: Mission, byId: Map<string, Troop>): EnemyStack[] {
  const out: EnemyStack[] = [];
  for (const row of ["back", "front"] as const) {
    const seen = cells.filter((c) => c.row === row).sort((a, b) => a.label.x - b.label.x);
    const data = mission.enemies.filter((e) => e.row === row).sort((a, b) => a.column - b.column);
    seen.forEach((_, i) => {
      out.push({
        troop: byId.get(data[i].troop) ?? null,
        count: data[i].count,
        row,
        column: data[i].column,
      });
    });
  }
  return out;
}

export function portraitDistance(a: number[], b: number[]): number {
  if (a.length !== b.length || !a.length) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum / a.length);
}

export function nearestTroop(
  feature: number[] | null,
  samples: PortraitSample[],
): { troop: string; distance: number } | null {
  if (!feature) return null;
  let best: { troop: string; distance: number } | null = null;
  for (const s of samples) {
    const d = portraitDistance(feature, s.feature);
    if (!best || d < best.distance) best = { troop: s.troop, distance: d };
  }
  return best && best.distance <= PORTRAIT_THRESHOLD ? best : null;
}

/** Adds a labelled portrait; drops the oldest beyond MAX_SAMPLES. Returns a new array. */
export function addSample(samples: PortraitSample[], sample: PortraitSample): PortraitSample[] {
  const rounded = { troop: sample.troop, feature: sample.feature.map((v) => Math.round(v * 1000) / 1000) };
  // A near-identical sample of the same troop adds nothing.
  if (samples.some((s) => s.troop === rounded.troop && portraitDistance(s.feature, rounded.feature) < 0.01)) {
    return samples;
  }
  return [...samples, rounded].slice(-MAX_SAMPLES);
}

/**
 * One sample per portrait of the game's art. Veteran and Elite troops share
 * the Regular portrait, so a portrait names the Regular troop.
 */
export function artSamples(data: ConquerorsData): PortraitSample[] {
  const byPortrait = new Map<string, Troop>();
  for (const t of data.troops) {
    const seen = byPortrait.get(t.portrait);
    if (!seen || (seen.rank !== "Regular" && t.rank === "Regular")) byPortrait.set(t.portrait, t);
  }
  return Object.entries(data.portraits).flatMap(([portrait, feature]) => {
    const troop = byPortrait.get(portrait);
    return troop ? [{ troop: troop.id, feature }] : [];
  });
}
