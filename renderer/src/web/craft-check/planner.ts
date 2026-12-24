import { useLatestWorker } from "@/web/latest-worker";
import type { Plan } from "./engine/route";
import type { Dataset, Item, ModDef } from "./engine/types";

/** Sent in one message, so the item and the targets keep pointing into ds.mods. */
export interface PlanRequest {
  ds: Dataset;
  item: Item;
  targets: ModDef[];
  /** In Exalted; no entry: unknown. */
  prices: Record<string, number | null>;
  /** Price of a white item on the same base. */
  base: number;
}

export function usePlanner() {
  const { result, ...job } = useLatestWorker<PlanRequest, Plan>(
    () =>
      new Worker(new URL("./planner.worker.ts", import.meta.url), {
        type: "module",
      }),
  );
  return { plan: result, ...job };
}
