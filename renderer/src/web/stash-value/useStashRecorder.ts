import { onUnmounted, shallowRef, watch, type Ref } from "vue";
import { until } from "@vueuse/core";
import { MainProcess } from "@/web/background/IPC";
import { useLeagues } from "@/web/background/Leagues";
import { usePoeninja } from "@/web/background/Prices";
import type { StashValueWidget } from "@/web/overlay/interfaces";
import type { StashReadResult } from "@ipc/types";
import { nameAreaSlots } from "./area";
import { useStashHistory, type StashHistoryData } from "./history";
import { dropLegacy, mergeLegacy } from "./legacy";
import { itemNameFromClipboard, mergeCounts, unnamedSlotAt } from "./reads";
import {
  buildSessions,
  closeExpired,
  priceOpenSession,
  priceSessions,
  recordRead,
} from "./sessions";
import { keptNames, nameItem, updateLayoutNames } from "./slot-names";
import { useUnitPrices } from "./useUnitPrices";
import {
  DEFAULT_HISTORY_LIMIT,
  DEFAULT_SESSION_IDLE_MINUTES,
} from "./widget-config";

/** How long a read stays usable for naming slots by price-checking them. */
const LABEL_WINDOW_MS = 10 * 60 * 1000;
/** How long a read waits for the league list, which only loads when the app starts. */
const LEAGUES_WAIT_MS = 5000;

export type StashRecorder = ReturnType<typeof useStashRecorder>;

/**
 * Records what is read from the stash: the history of the selected league, its sessions and
 * their prices.
 */
export function useStashRecorder(
  /** Always asked again: every config save replaces the whole config with a fresh copy, so
   * a reference kept from setup goes stale. */
  config: () => StashValueWidget,
  now: Ref<number>,
  on: {
    /** A read is in; null: no known tab was open. */
    read: (tab: string | null) => void;
    leagueChange: () => void;
  },
) {
  const { queuePricesFetch, pricesVersion, pricesLeague } = usePoeninja();
  const { isLoading: leaguesLoading } = useLeagues();
  const store = useStashHistory();
  const unitPrice = useUnitPrices();

  const lastRead = shallowRef<(StashReadResult & { at: number }) | null>(null);
  const error = shallowRef<string | null>(null);
  /** set when the last read changed nothing; `at` = the tab's latest snapshot */
  const unchanged = shallowRef<{ tab: string; at: number } | null>(null);

  function idleMs() {
    return (
      (config().sessionIdleMinutes ?? DEFAULT_SESSION_IDLE_MINUTES) * 60_000
    );
  }

  const preparedLeagues = new Set<string>();
  /**
   * The selected league's history, brought up to date the first time it is used; null if it
   * can't be loaded.
   */
  async function loadHistory(): Promise<StashHistoryData | null> {
    const data = await store.load();
    const league = store.league.value;
    if (data && league && !preparedLeagues.has(league)) {
      preparedLeagues.add(league);
      prepareHistory(data);
      trimAll();
    }
    return data;
  }

  function prepareHistory(data: StashHistoryData) {
    if (mergeLegacy(data, config())) {
      // drop the config copy only once the history file has it
      store.save().then((ok) => {
        if (ok) dropLegacy(config());
      });
    }
    const hasHistory = Object.values(data.history).some((s) => s.length);
    if (!data.sessions.length && hasHistory) {
      // history from before sessions existed
      buildSessions(data, Date.now(), idleMs(), store.nameOf);
      store.save();
    } else if (closeExpired(data, Date.now(), idleMs(), store.nameOf)) {
      store.save();
    }
  }
  loadHistory();

  // what is on screen belongs to the league before
  // sync: a read that was waiting for the league list must not be cleared after it's in
  watch(
    store.league,
    () => {
      lastRead.value = null;
      error.value = null;
      unchanged.value = null;
      on.leagueChange();
      now.value = Date.now();
      loadHistory();
    },
    { flush: "sync" },
  );
  // sessions keep the prices of their reads, so have them ready
  queuePricesFetch();

  function trimAll() {
    for (const [tab, limit] of Object.entries(config().historyLimit ?? {})) {
      store.trim(tab, limit);
    }
  }
  // apply lowered snapshot limits once settings are saved (the config is replaced then)
  watch(() => config().historyLimit, trimAll);

  const readHandler = MainProcess.onEvent(
    "MAIN->CLIENT::stash-read",
    async (e) => {
      // a league that has ended is replaced once the league list is in: don't record for
      // it. If the list doesn't come, the selected league is still the best guess.
      await until(leaguesLoading).toBe(false, { timeout: LEAGUES_WAIT_MS });
      const data = await loadHistory();
      now.value = Date.now();
      error.value = e.error;
      const result = e.result && nameAreaSlots(e.result, config().areaItems);
      // without the history a read can't be recorded: the widget says why
      lastRead.value = data && result ? { ...result, at: Date.now() } : null;
      unchanged.value = null;
      const tab = (data && result?.tab) || null;
      if (tab) {
        if (mergeRead(data!, tab, result!)) {
          queuePricesFetch();
        } else {
          unchanged.value = { tab, at: data!.history[tab].at(-1)!.at };
        }
      }
      on.read(tab);
    },
  );

  // Price-checking an item while its stash tab is open names it, if it is in a slot that
  // can hold any item. The layout names every other slot, and nothing overrides that.
  const itemHandler = MainProcess.onEvent("MAIN->CLIENT::item-text", (e) => {
    const read = lastRead.value;
    const data = store.data.value;
    if (!data || !read?.tab || Date.now() - read.at > LABEL_WINDOW_MS) return;
    const name = itemNameFromClipboard(e.clipboard);
    if (!name) return;
    const ratio = window.devicePixelRatio || 1;
    const px = (e.position.x - window.screenX) * ratio;
    const py = (e.position.y - window.screenY) * ratio;
    const slot = unnamedSlotAt(read, px, py, e.clipboard);
    if (slot && nameItem(data, read.tab, slot.key, name)) {
      updatePrices(data);
      store.save();
    }
  });

  onUnmounted(() => {
    readHandler.abort();
    itemHandler.abort();
  });

  /**
   * Fold a read into the tab's history and the open session. Returns false when no count
   * changed.
   */
  function mergeRead(
    data: StashHistoryData,
    tab: string,
    read: StashReadResult,
  ): boolean {
    updateLayoutNames(data, tab, read.slots);
    const latest = data.history[tab]?.at(-1);
    const { counts, approx } = mergeCounts(read, latest);
    const changed = recordRead(
      data,
      tab,
      counts,
      approx,
      keptNames(latest, counts, data.names[tab]),
      Date.now(),
      idleMs(),
      store.nameOf,
    );
    updatePrices(data);
    store.trim(tab, config().historyLimit[tab] ?? DEFAULT_HISTORY_LIMIT);
    store.save();
    return changed;
  }

  /**
   * Once this league's prices are loaded: note them for the open session, and fill in what
   * ended ones are missing. Returns true if there is anything to save.
   */
  function updatePrices(data: StashHistoryData): boolean {
    if (!pricesLeague.value || pricesLeague.value !== store.league.value) {
      return false;
    }
    const open = priceOpenSession(
      data,
      Date.now(),
      idleMs(),
      store.nameOf,
      unitPrice,
    );
    return priceSessions(data, store.nameOf, unitPrice) || open;
  }

  // end a session once it has been idle long enough, and update prices when new ones
  // arrive: a read may have used old ones, and only then asked for a download
  watch(now, (t) => {
    const data = store.data.value;
    if (data && closeExpired(data, t, idleMs(), store.nameOf)) {
      updatePrices(data);
      store.save();
    }
  });
  watch(pricesVersion, () => {
    const data = store.data.value;
    if (data && updatePrices(data)) store.save();
  });

  return { store, unitPrice, idleMs, updatePrices, lastRead, error, unchanged };
}
