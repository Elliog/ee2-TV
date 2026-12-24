import { computed, shallowRef, type Ref } from "vue";
import type { StashSession } from "./history";
import {
  endSession,
  rowId,
  sessionWorth,
  summarize,
  type SessionSummary,
} from "./sessions";
import type { StashRecorder } from "./useStashRecorder";

/** A session with its value, as the widget shows it. */
export interface SessionCard extends SessionSummary {
  idx: number;
  session: StashSession;
  /** tabs of the session before that this one hasn't read yet */
  notRead: string[];
  excludedTabs: Set<string>;
}

export interface SessionListItem {
  idx: number;
  at: number;
  net: number;
  worth: number | null;
}

/** The session picked in the list, and what the player can change in it. */
export function useSessionCard(
  { store, unitPrice, idleMs, updatePrices }: StashRecorder,
  now: Ref<number>,
) {
  /** index of the session picked in the list; null = the latest */
  const selected = shallowRef<number | null>(null);
  const sessions = computed(() => store.data.value?.sessions ?? []);

  /** The session picked in the list, else the latest, with its value. */
  const card = computed<SessionCard | null>(() => {
    const data = store.data.value;
    const list = sessions.value;
    if (!data || !list.length) return null;
    const idx = Math.min(selected.value ?? list.length - 1, list.length - 1);
    const session = list[idx];
    const summary = summarize(
      data,
      session,
      now.value,
      idleMs(),
      store.nameOf,
      unitPrice,
    );
    const prev = list[idx - 1] as StashSession | undefined;
    const notRead =
      summary.open && prev
        ? Object.keys(prev.tabs).filter((tab) => !session.tabs[tab])
        : [];
    return {
      ...summary,
      idx,
      session,
      notRead,
      excludedTabs: new Set(session.excludedTabs),
    };
  });

  /** Every session, newest first, with its net (independent of the clock). */
  const list = computed<SessionListItem[]>(() => {
    const data = store.data.value;
    if (!data) return [];
    return sessions.value
      .map((s, idx) => ({
        idx,
        at: s.openedAt,
        net: summarize(data, s, 0, idleMs(), store.nameOf, unitPrice).net,
        worth: sessionWorth(s),
      }))
      .reverse();
  });

  /** when the last session stops taking reads, if it still does */
  const expiry = computed(() => {
    const s = sessions.value.at(-1);
    return s && s.endedAt == null ? s.lastAt + idleMs() : null;
  });

  /** The session reads still join, if any (as of the last clock tick). */
  const open = computed(() =>
    expiry.value != null && now.value < expiry.value
      ? sessions.value.at(-1)!
      : null,
  );

  function end() {
    const data = store.data.value;
    const s = card.value?.session;
    if (!data || !s || s.endedAt != null) return;
    endSession(data, s, store.nameOf);
    updatePrices(data);
    store.save();
  }

  function setClock(tab: string) {
    const s = card.value?.session;
    if (!s) return;
    s.clockTab = tab;
    store.save();
  }

  function toggleTab(tab: string) {
    const s = card.value?.session;
    if (!s) return;
    s.excludedTabs = toggled(s.excludedTabs, tab);
    if (!s.excludedTabs.length) delete s.excludedTabs;
    store.save();
  }

  function toggleRow(tab: string, key: string) {
    const s = card.value?.session;
    if (!s) return;
    s.excluded = toggled(s.excluded, rowId(tab, key));
    if (!s.excluded.length) delete s.excluded;
    store.save();
  }

  return {
    selected,
    card,
    list,
    open,
    expiry,
    end,
    setClock,
    toggleTab,
    toggleRow,
  };
}

function toggled(list: string[] | undefined, item: string): string[] {
  const set = new Set(list);
  if (set.has(item)) set.delete(item);
  else set.add(item);
  return [...set];
}
