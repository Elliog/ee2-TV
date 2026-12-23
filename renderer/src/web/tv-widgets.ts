import type { Config } from "./Config";

/** ee2-TV widgets, one instance each, with their widget menu icon. */
const TV_WIDGET_ICONS: Record<string, string> = {
  "expedition-check": "fa-route",
  "market-prices": "fa-coins",
  "army-check": "fa-chess-rook",
  "craft-check": "fa-hammer",
  "farm-guide": "fa-map",
  "stash-value": "fa-sack-dollar",
};
export const TV_WIDGETS = Object.keys(TV_WIDGET_ICONS);

// Kept out of upgradeConfig so its version numbers stay upstream's. Idempotent,
// runs on every load: each TV widget exists exactly once (its hotkey can then
// be set from the Hotkeys page without adding the widget first). Extra copies,
// left by builds where these were multi-instance, are dropped; the oldest stays.
// An untitled one gets its icon, so the widget menu does not list it as "#id".
export function ensureTvWidgets(config: Config): Config {
  for (const wmType of TV_WIDGETS) {
    const copies = config.widgets.filter((w) => w.wmType === wmType);
    if (copies.length > 1) {
      const keep = copies.reduce((a, b) => (b.wmId < a.wmId ? b : a));
      config.widgets = config.widgets.filter((w) => w.wmType !== wmType || w === keep);
    } else if (!copies.length) {
      config.widgets.push({
        wmId: Math.max(0, ...config.widgets.map((w) => w.wmId)) + 1,
        wmType,
        wmTitle: "",
        wmWants: "hide",
        wmZorder: null,
        wmFlags: ["uninitialized"],
      });
    }
  }
  for (const w of config.widgets) {
    if (w.wmType in TV_WIDGET_ICONS && !w.wmTitle) w.wmTitle = `{icon=${TV_WIDGET_ICONS[w.wmType]}}`;
  }
  return config;
}
