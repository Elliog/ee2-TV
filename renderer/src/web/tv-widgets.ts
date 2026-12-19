import type { Config } from "./Config";
import type * as widget from "./overlay/widgets";

// ee2-TV widgets, kept out of upgradeConfig so its version numbers stay
// upstream's. Idempotent, runs on every load:
// - the Conquerors battle and Market prices widgets always exist, so their
//   hotkeys can be set from the Hotkeys page without adding them first;
// - one Market prices widget (extra copies are folded into the first one).
export function ensureTvWidgets(config: Config): Config {
  const nextId = () => Math.max(0, ...config.widgets.map((w) => w.wmId)) + 1;
  // Single-instance widgets cannot be added from the widget menu.
  for (const wmType of ["army-check", "market-prices"]) {
    if (!config.widgets.some((w) => w.wmType === wmType)) {
      config.widgets.push({
        wmId: nextId(),
        wmType,
        wmTitle: "",
        wmWants: "hide",
        wmZorder: null,
        wmFlags: ["uninitialized"],
      });
    }
  }
  const markets = config.widgets.filter(
    (w) => w.wmType === "market-prices",
  ) as widget.MarketPricesWidget[];
  if (markets.length > 1) {
    const [first, ...rest] = markets;
    first.favorites = [
      ...new Set([...(first.favorites ?? []), ...rest.flatMap((w) => w.favorites ?? [])]),
    ];
    first.hotkey ??= rest.find((w) => w.hotkey)?.hotkey ?? null;
    config.widgets = config.widgets.filter(
      (w) => !(rest as widget.Widget[]).includes(w),
    );
  }
  return config;
}
