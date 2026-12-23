import { onUnmounted, shallowRef } from "vue";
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

/** One plan at a time: a new request or `clear` drops the one in progress. */
export function usePlanner() {
  const plan = shallowRef<Plan | null>(null);
  const computing = shallowRef(false);
  const error = shallowRef("");
  let worker: Worker | null = null;

  function stop() {
    worker?.terminate();
    worker = null;
    computing.value = false;
  }
  function clear() {
    stop();
    plan.value = null;
    error.value = "";
  }
  function compute(request: PlanRequest) {
    clear();
    computing.value = true;
    worker = new Worker(new URL("./planner.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: MessageEvent<Plan>) => {
      plan.value = data;
      stop();
    };
    worker.onerror = (e) => {
      error.value = e.message;
      stop();
    };
    worker.postMessage(request);
  }
  onUnmounted(stop);
  return { plan, computing, error, compute, clear };
}
