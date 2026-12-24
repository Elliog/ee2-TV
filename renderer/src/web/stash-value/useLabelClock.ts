import { onUnmounted, watch, type Ref } from "vue";
import { nextLabelChange } from "./labels";

/**
 * Advance the clock only at the moment a visible "ago" label changes (each second while
 * something is under a minute old, else at the next minute or hour) or the open session
 * ends, and only while the overlay is shown.
 */
export function useLabelClock(
  now: Ref<number>,
  active: Ref<boolean>,
  /** times written as "ago" */
  shownTimes: Ref<number[]>,
  /** when the open session ends, if there is one */
  sessionExpiry: Ref<number | null>,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  function schedule() {
    clearTimeout(timer);
    if (!active.value) return;
    const t0 = Date.now();
    let next = Infinity;
    for (const at of shownTimes.value) {
      next = Math.min(next, nextLabelChange(at, t0));
    }
    const expiry = sessionExpiry.value;
    if (expiry != null) next = Math.min(next, Math.max(expiry, t0 + 1000));
    if (next === Infinity) return;
    timer = setTimeout(() => {
      now.value = Date.now();
      schedule();
    }, next - t0);
  }
  watch(active, (shown) => {
    if (shown) now.value = Date.now();
    schedule();
  });
  watch([shownTimes, sessionExpiry], schedule);
  schedule();
  onUnmounted(() => clearTimeout(timer));
}
