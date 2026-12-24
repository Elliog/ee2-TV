// --- Rune layer (independent of the pricing) -------------------------------
// Arrives on its own IPC event, at its own time, and may be absent entirely
// while the price rows work perfectly well. Nothing in the pricing path
// reads any of this.
import { onUnmounted, shallowRef, watch } from "vue";
import { Host } from "@/web/background/IPC";
import type { ExpeditionWidget } from "../overlay/widgets";
import {
  loadCombinationTable,
  loadRuneTiers,
  runesForRewardRow,
  type CombinationTable,
  type ResolvedRune,
  type RuneTiersFile,
} from "./rune-value";

interface RuneCell {
  index: number;
  x: number;
  width: number;
  y: number;
  height: number;
  tier: "none" | "gold" | "purple" | "blue";
  carriesForward: boolean;
}

export interface RuneRow {
  y: number;
  height: number;
  cells: RuneCell[];
  strip?: { x: number; width: number; goldProfile: number[] };
}

export function useRuneLayer(config: () => ExpeditionWidget) {
  const runeRows = shallowRef<RuneRow[]>([]);
  // Last rune reply (with its press). The "region too wide" hint needs that press
  // to be the one of the text reply on screen. Display only: never requests
  // detection.
  const runeReply = shallowRef<{
    pressTime: number;
    rows: number;
    diagnostic?: string;
  } | null>(null);
  const comboTable = shallowRef<CombinationTable | null>(null);
  const runeTiers = shallowRef<RuneTiersFile | null>(null);

  // Fetched once, and only if the user has the layer switched on - no reason to
  // pull ~48KB of recipe data for someone who never enables it. Re-checked on
  // toggle rather than at startup.
  let runeDataRequested = false;
  function ensureRuneData() {
    if (runeDataRequested) return;
    runeDataRequested = true;
    loadCombinationTable().then((t) => {
      comboTable.value = t;
    });
    loadRuneTiers().then((r) => {
      runeTiers.value = r;
    });
  }
  watch(
    () => config().trackRunes,
    (on) => {
      if (on) ensureRuneData();
      // Clear stale rune results the moment the layer is switched off, so the
      // display cannot keep showing hints derived from a scan that is no longer
      // running.
      else {
        clear();
      }
    },
    { immediate: true },
  );

  function clear() {
    runeRows.value = [];
    runeReply.value = null;
  }

  const listener = Host.onEvent("MAIN->CLIENT::expedition-runes", (e) => {
    if (e.target !== "expedition-price") return;
    // A late reply arriving after the layer was switched off must not repopulate
    // the display - the request that produced it was already in flight.
    if (!config().trackRunes) return;
    runeRows.value = e.rows;
    // Kept apart from runeRows so "no reply yet" (null) and "replied with zero
    // rows" (0) differ: only the latter can mean the region is too wide.
    runeReply.value = {
      pressTime: e.pressTime,
      rows: e.rows.length,
      diagnostic: e.diagnostic,
    };
  });
  onUnmounted(() => listener.abort());

  // Name-first: the recipe is picked from the row's RAW text (not the
  // price-matching `parsed.name`, which has been stripped for a different purpose)
  // against the recipe table - see rune-identity.ts - so names show whenever the
  // text resolves, strip or not. The strip, when joined, only adds its cell count
  // as a tie-break and the per-slot gilding. Off means off: runesForRewardRow
  // returns before touching the table when trackRunes is unset.
  function runesFor(text: string, strip: RuneRow | null): ResolvedRune[] {
    return runesForRewardRow(
      config().trackRunes,
      comboTable.value,
      runeTiers.value,
      text,
      strip,
      regionAspect(),
    );
  }

  // Region width over region height, in screen pixels: the overlay spans the game
  // window, so the calibrated fractions scale with window.innerWidth/innerHeight
  // (same basis as regionHeightVh). rune-slots.ts needs it for its pitch check.
  function regionAspect(): number | undefined {
    const r = config().region;
    if (!r || !r.width || !r.height) return undefined;
    return (r.width * window.innerWidth) / (r.height * window.innerHeight);
  }

  return { runeRows, runeReply, clear, runesFor };
}
