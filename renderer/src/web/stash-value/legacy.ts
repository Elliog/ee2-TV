// Snapshots kept in the config by versions that had no history file.
import type { LegacyStashValueData } from "@/web/overlay/interfaces";
import type { StashHistoryData, StashSnapshot } from "./history";

/** Copy them into the history. Returns false if the config holds none. */
export function mergeLegacy(
  data: StashHistoryData,
  cfg: LegacyStashValueData,
): boolean {
  if (!cfg.history && !cfg.tabs && !cfg.slotNames) return false;
  const legacy = { ...cfg.history };
  for (const [tab, state] of Object.entries(cfg.tabs ?? {})) {
    // configs from before history existed: the stored state is the only snapshot
    legacy[tab] ??= [{ at: state.readAt, slots: state.slots }];
  }
  for (const [tab, snaps] of Object.entries(legacy)) {
    const names = (data.names[tab] ??= {});
    const known = new Set((data.history[tab] ?? []).map((s) => s.at));
    const added: StashSnapshot[] = [];
    for (const snap of snaps) {
      const counts: Record<string, number> = {};
      for (const [key, slot] of Object.entries(snap.slots)) {
        counts[key] = slot.count;
        if (slot.name) names[key] ??= slot.name;
      }
      if (!known.has(snap.at)) added.push({ at: snap.at, counts });
    }
    data.history[tab] = [...(data.history[tab] ?? []), ...added].sort(
      (a, b) => a.at - b.at,
    );
  }
  for (const [tab, learned] of Object.entries(cfg.slotNames ?? {})) {
    data.learned ??= {};
    data.learned[tab] = { ...learned, ...data.learned[tab] };
  }
  return true;
}

export function dropLegacy(cfg: LegacyStashValueData) {
  delete cfg.history;
  delete cfg.tabs;
  delete cfg.slotNames;
}
