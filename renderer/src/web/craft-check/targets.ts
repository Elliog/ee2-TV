import type { ModDef } from "./engine/types";

/** More wanted mods than this would freeze the overlay while planning. */
export const MAX_TARGETS = 4;

/** Adds or removes a wanted mod; one per mod group, since they exclude each other. */
export function toggleTarget(targets: ModDef[], mod: ModDef): ModDef[] {
  if (targets.includes(mod)) return targets.filter((m) => m !== mod);
  const others = targets.filter((m) => !m.g.some((g) => mod.g.includes(g)));
  return others.length < MAX_TARGETS ? [...others, mod] : targets;
}
