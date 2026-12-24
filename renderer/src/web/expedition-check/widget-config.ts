import type { ExpeditionWidget } from "../overlay/widgets";
import { DEFAULT_REGION } from "./region";
import { migrateRewardNames } from "./reward-names";

// The reasoning for the value, and the rest of the polling constants, live in
// usePanelScan.ts.
export const DEFAULT_POLL_INTERVAL_MS = 3000;

// Sits just right of the capture region, top edge aligned with it - re-applied
// whenever the region's VALUES change (a recalibration), so the results panel
// follows it. A config reload that leaves the values equal does not count. A manual
// drag afterward (via this widget's own move handles) simply overwrites `anchor`
// again and stands until the next real region change.
export function positionRightOfRegion(
  config: ExpeditionWidget,
  region: { x: number; y: number; width: number },
) {
  config.anchor = {
    pos: "tl",
    x: Math.min((region.x + region.width) * 100 + 1, 95),
    y: region.y * 100,
  };
}

/** Settings of a new widget, and those an earlier version didn't have. */
export function initConfig(config: ExpeditionWidget) {
  if (config.wmFlags[0] === "uninitialized") {
    config.mode = "hotkey";
    config.hotkey = "Shift + M";
    config.region = { ...DEFAULT_REGION };
    positionRightOfRegion(config, config.region);
    config.pollIntervalMs = DEFAULT_POLL_INTERVAL_MS;
    config.showRawOcr = false;
    config.colorCodeValues = true;
    config.rewardNames = "hidden";
    config.trackRunes = false;
    config.continuousScan = false;
  }
  // Backfill for a widget saved before these existed - strict undefined checks,
  // not falsy, so an existing user's deliberate "off" is never overwritten.
  if (config.colorCodeValues === undefined) {
    config.colorCodeValues = true;
  }
  // Unlike the backfills around it, this one also changes an existing widget: names
  // are hidden for everyone, whatever the old uncapNameWidth checkbox held (owner).
  migrateRewardNames(config);
  // Rune tracking defaults OFF, including for existing widgets: it is a new,
  // second layer on top of pricing that already works, and an upgrade should not
  // silently start doing extra per-frame image analysis for someone who never
  // asked for it.
  if (config.trackRunes === undefined) {
    config.trackRunes = false;
  }
  // Continuous watching defaults OFF, including for existing widgets, for the
  // same reason rune tracking does: it makes the app do real, repeated work
  // (a screenshot and an OCR subprocess per tick, forever) that the previous
  // behaviour did not, and an upgrade must not start doing that for someone who
  // never asked. Hotkey-driven scanning stays the default.
  if (config.continuousScan === undefined) {
    config.continuousScan = false;
  }
  // `pollIntervalMs` existed in the config type from the start but nothing ever
  // read it - the poll ran on a hardcoded constant. Now that it drives a timer
  // that runs for the whole session, the stored 700 every existing widget was
  // initialized with would mean a screenshot + OCR subprocess roughly every
  // 0.7s forever, which is not what anyone chose: it was a dead default nobody
  // could see or change. Migrate exactly that value (and unset) to the real
  // one; any other value is a deliberate user choice and is left alone.
  if (config.pollIntervalMs === undefined || config.pollIntervalMs === 700) {
    config.pollIntervalMs = DEFAULT_POLL_INTERVAL_MS;
  }
  // No "invisible-on-blur" here (unlike e.g. Stopwatch, which this was originally
  // modeled on): the whole point of this widget is to show scan results *during*
  // normal play, i.e. exactly while the overlay is unfocused/click-through.
  config.wmFlags = [];
}
