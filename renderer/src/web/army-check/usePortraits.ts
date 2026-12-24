import { onUnmounted, shallowRef } from "vue";
import { MainProcess } from "@/web/background/IPC";
import type { Troop } from "./data";

/** The troops' portraits, read by main from the game install. */
export function usePortraits() {
  /** portrait art path -> image */
  const images = shallowRef<Record<string, string>>({});
  /** nothing more to wait for: they are here and decoded, or could not be read */
  const settled = shallowRef(false);
  let asked = false;

  /** Ask for them, once the game is surely running. Again only after a failure. */
  function request(troops: Troop[]) {
    if (asked) return;
    asked = true;
    settled.value = false;
    MainProcess.sendEvent({
      name: "CLIENT->MAIN::army-portraits",
      payload: { names: [...new Set(troops.map((tr) => tr.portrait))] },
    });
  }

  const listener = MainProcess.onEvent(
    "MAIN->CLIENT::army-portraits",
    async (e) => {
      if (e.error) console.warn(`army portraits: ${e.error}`);
      const sources = Object.values(e.images);
      if (!sources.length) asked = false;
      // Decoded first, so that they are all drawn at once.
      await Promise.allSettled(
        sources.map(async (src) => {
          const image = new Image();
          image.src = src;
          await image.decode();
        }),
      );
      images.value = e.images;
      settled.value = true;
    },
  );
  onUnmounted(() => listener.abort());

  return { images, settled, request };
}
