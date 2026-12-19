// Whether a reward row names its reward, and how wide that makes the widget.
//
// The name after the price ("1x rune of wisdom") only matters when a read goes
// wrong: it is how a misread is spotted. During play it is text covering the game,
// so "hidden" is the default (owner, 2026-12-15) and the other two are for
// troubleshooting. "short" and "full" are exactly what the old uncapNameWidth
// checkbox did off and on, folded into this one setting.

import { chipText, type ExpeditionRowData } from "./rune-display";

export type RewardNames = "hidden" | "short" | "full";

/**
 * Backfill for a widget saved before this setting existed. Hidden whatever the old
 * checkbox held - the owner wanted names off by default for the existing widget too.
 * The old key is dropped so nothing can go on reading it.
 */
export function migrateRewardNames(config: {
  rewardNames?: RewardNames;
  uncapNameWidth?: boolean;
}): void {
  if (config.rewardNames === undefined) config.rewardNames = "hidden";
  delete config.uncapNameWidth;
}

// The rune list's second line is text-xs under a text-lg price, and `ch` here
// resolves against the container's font, so a list character takes about three
// quarters of the room a price character does.
const NAME_CH_SCALE = 1.1;

/**
 * CSS width for the rows container. Every row gets this width, so the boxes line
 * up down the panel.
 *
 * @param runes whether rune tracking is on (tier chips drawn after the price)
 */
export function rowsWidth(rows: ExpeditionRowData[], names: RewardNames, runes: boolean): string {
  if (rows.length === 0) return "26ch";
  if (names === "short") return "16rem";
  const hidden = names === "hidden";
  const longest = rows.reduce(
    (max, r) => {
      // a chip is its text plus about one ch of padding and gap
      const chips = runes ? r.runes.reduce((n, rune) => n + chipText(rune).length + 1, 0) : 0;
      const name = hidden ? 0 : Math.ceil(`${r.quantity}x ${r.displayName}`.length * NAME_CH_SCALE);
      return Math.max(max, name + r.priceText.length + chips);
    },
    hidden ? 4 : 20,
  );
  return `${longest + (hidden ? 3 : 6)}ch`;
}
