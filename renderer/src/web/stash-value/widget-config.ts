import type { StashValueWidget } from "@/web/overlay/interfaces";
import { DEFAULT_AREA } from "@ipc/stash-area";
import { DEFAULT_AREA_ITEMS } from "./area";

export const DEFAULT_SESSION_IDLE_MINUTES = 10;
export const DEFAULT_HISTORY_LIMIT = 20;

/** Settings of a new widget, and those an earlier version didn't have. */
export function initConfig(config: StashValueWidget) {
  // Stays open (alongside other widgets) until closed with ×, but is only drawn while the
  // overlay is active: clicking back into the game makes it vanish with the overlay, and
  // opening the overlay brings it back. Nothing is shown or hidden on focus changes, so
  // the config save that runs when the overlay loses focus can't undo anything.
  if (config.wmFlags[0] === "uninitialized") {
    // Centre-top: clear of the stash panel (left), so it is never in the screenshot read.
    config.anchor = { pos: "tc", x: 50, y: 12 };
  }
  config.wmFlags = ["invisible-on-blur"];
  config.readKey ??= null;
  config.areaKey ??= null;
  config.area ??= { ...DEFAULT_AREA };
  config.areaItems ??= [...DEFAULT_AREA_ITEMS];
  if (config.wmZorder === "exclusive") {
    config.wmZorder = null; // from an earlier version; bringToTop assigns one
  }
  config.historyLimit ??= {};
  config.sessionIdleMinutes ??= DEFAULT_SESSION_IDLE_MINUTES;
  delete config.minSnapshotMinutes; // replaced by sessions
}
