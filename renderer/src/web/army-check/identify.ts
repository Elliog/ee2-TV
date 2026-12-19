// Which troop stands in each cell of a battle window.
//
// Campaign and castle battles are fixed in the game data, and their count
// sequences are unique, so the counts alone name the mission and every troop.
// Endgame battles are generated: their troops come from portraits the user
// has labelled once (or that were learned from a campaign battle).
import type { Mission, Troop } from "./data";
import type { CountCell } from "./parse";
import type { EnemyStack } from "./recommend";

export interface PortraitSample {
  troop: string;
  feature: number[];
}

/** Max RMS colour difference (0..1) for a portrait to count as the same troop. */
export const PORTRAIT_THRESHOLD = 0.07;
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
