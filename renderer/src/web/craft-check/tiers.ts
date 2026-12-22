import { families, poolOf } from "./engine/engine";
import type { Dataset, Item, ModDef } from "./engine/types";

export interface TierOf {
  /** 1 is the highest. */
  tier: number;
  /** How many tiers this mod has on the base. */
  of: number;
}

/** The tier of every mod the base can have, those only a bone brings included. */
export function modTiers(ds: Dataset, item: Item): Map<ModDef, TierOf> {
  const pool = poolOf(ds, item);
  const bone = [...pool.desecrated, ...pool.breach].map((i) => ds.mods[i]);
  // Bone mods apart and first: a mod that also rolls normally keeps its usual tier.
  return new Map(
    [...families(ds, item, bone), ...families(ds, item)].flatMap((f) =>
      f.tiers.map(({ mod, tier }): [ModDef, TierOf] => [
        mod,
        { tier, of: f.tiers.length },
      ]),
    ),
  );
}
