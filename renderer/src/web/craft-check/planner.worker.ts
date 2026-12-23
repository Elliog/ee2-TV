import { buildActions } from "./engine/actions";
import { planRoute } from "./engine/route";
import type { PlanRequest } from "./planner";

/** Off the main thread: seven mods take several seconds. */
self.onmessage = ({ data }: MessageEvent<PlanRequest>) => {
  const { ds, item, targets, prices, base } = data;
  const price = (name: string) => prices[name] ?? null;
  self.postMessage(
    planRoute(ds, item, targets, buildActions(ds), price, { base }),
  );
};
