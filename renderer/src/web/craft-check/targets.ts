import type { ModDef } from "./engine/types";

/** What a Rare item holds, and the most the planner can take. */
export const MAX_TARGETS = 6;

/** Adds or removes a wanted mod, prefixes first; one per mod group, since they exclude each other. */
export function toggleTarget(targets: ModDef[], mod: ModDef): ModDef[] {
  if (targets.includes(mod)) return targets.filter((m) => m !== mod);
  const others = targets.filter((m) => !m.g.some((g) => mod.g.includes(g)));
  return others.length < MAX_TARGETS
    ? [...others, mod].sort((a, b) => Number(a.t === "s") - Number(b.t === "s"))
    : targets;
}
