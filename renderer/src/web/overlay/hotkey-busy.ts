import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { MainProcess } from "@/web/background/IPC";

/** An answer that comes sooner needs no sign: it would only flash. */
const SHOW_AFTER_MS = 150;
/** In case the end is never announced. */
const GIVE_UP_AFTER_MS = 20_000;

/** The widget whose hotkey was pressed and that has nothing to show yet, or null. */
export const useHotkeyBusy = createGlobalState(() => {
  const shown = shallowRef<ReadonlyMap<number, string>>(new Map());
  const timers = new Map<number, Array<ReturnType<typeof setTimeout>>>();

  function end(id: number) {
    timers.get(id)?.forEach(clearTimeout);
    timers.delete(id);
    if (!shown.value.has(id)) return;
    shown.value = new Map([...shown.value].filter(([other]) => other !== id));
  }

  MainProcess.onEvent("MAIN->CLIENT::hotkey-busy", ({ id, widget, busy }) => {
    end(id);
    if (!busy) return;
    timers.set(id, [
      setTimeout(() => {
        shown.value = new Map(shown.value).set(id, widget);
      }, SHOW_AFTER_MS),
      setTimeout(() => end(id), GIVE_UP_AFTER_MS),
    ]);
  });

  return computed(() => [...shown.value.values()].at(-1) ?? null);
});
