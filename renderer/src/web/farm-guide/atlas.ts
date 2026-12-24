/** The atlas passives of a farm: the option to take, and where they are on the tree. */
import { ATLAS_PASSIVES, ATLAS_TREES } from "./atlas-tree";
import type { Profile } from "./profiles";

/** The player's own options (from 1), by passive. */
export type AtlasChoices = Record<string, number>;

export interface AtlasPoint {
  name: string;
  /** Null when neither the player nor the guide says. */
  option: number | null;
  guide: number | null;
}

export function atlasPoints(
  profile: Profile,
  choices: AtlasChoices,
): AtlasPoint[] {
  return profile.atlas.map(([name, guide]) => ({
    name,
    option: choices[name] ?? guide,
    guide,
  }));
}

/** The player's options once one is picked. Picking the guide's keeps none. */
export function chooseOption(
  profile: Profile,
  choices: AtlasChoices,
  passive: string,
  option: number,
): AtlasChoices {
  const guide = profile.atlas.find(([name]) => name === passive)?.[1];
  const picked = Object.entries({ ...choices, [passive]: option });
  return Object.fromEntries(
    picked.filter(([name]) => name !== passive || option !== guide),
  );
}

const MAP_WIDTH = 270;
/** Tree units left around the passives, to see what they are linked to. */
const MARGIN = 200;
/** Pixels per tree unit, unless the passives are too far apart to fit. */
const MAX_SCALE = 0.14;

/** One map per tree with passives to set: the part of the tree around them. */
export function treeViews(points: AtlasPoint[]) {
  const names = new Set(points.map((p) => ATLAS_PASSIVES[p.name].tree));
  return [...names].map((tree) => {
    const placed = points
      .map((point) => ({ ...point, ...ATLAS_PASSIVES[point.name] }))
      .filter((point) => point.tree === tree);
    const xs = placed.map((p) => p.x);
    const ys = placed.map((p) => p.y);
    const spread = Math.max(...xs) - Math.min(...xs) + 2 * MARGIN;
    const scale = Math.min(MAX_SCALE, MAP_WIDTH / spread);
    const x0 = (Math.min(...xs) + Math.max(...xs)) / 2 - MAP_WIDTH / scale / 2;
    const y0 = Math.min(...ys) - MARGIN;
    const treeHeight = Math.max(...ys) + MARGIN - y0;
    return {
      tree,
      paths: ATLAS_TREES[tree],
      width: MAP_WIDTH,
      height: treeHeight * scale,
      viewBox: `${x0} ${y0} ${MAP_WIDTH / scale} ${treeHeight}`,
      points: placed.map((p) => ({
        ...p,
        left: (p.x - x0) * scale,
        top: (p.y - y0) * scale,
      })),
    };
  });
}
