import { computed, ref, shallowRef, type ComputedRef } from "vue";
import { STASH_TAB_TYPES } from "@ipc/stash-tab-types";
import type { StashSession, StashSnapshot } from "./history";
import { tabLabel } from "./labels";
import { countMissed, type MissedSlots } from "./reads";
import { snapshotValue } from "./sessions";
import { compareSnapshots } from "./slot-names";
import type { StashRecorder } from "./useStashRecorder";
import { iconOf } from "./useUnitPrices";

/** An item of a stored tab, at current prices. */
export interface ItemRow {
  key: string;
  name: string | null;
  icon: string | null;
  count: number;
  /** count shown abbreviated in game ("19K"): a lower bound */
  approx: boolean;
  /** value in divines at current prices, null if unpriced */
  div: number | null;
}

export interface TabItemRow extends ItemRow {
  tab: string;
}

export interface ChangedRow extends ItemRow {
  /** count change vs the preceding snapshot */
  countDelta: number;
  /** value change vs the preceding snapshot at current prices, null if unpriced */
  delta: number | null;
}

export interface SnapshotSummary {
  idx: number;
  at: number;
  total: number;
  /** change vs the preceding snapshot; null for the first */
  net: number | null;
}

/** One snapshot of a tab, compared with the one just before it. */
export interface TabView {
  tab: string;
  idx: number;
  at: number;
  prev: StashSnapshot | null;
  total: number;
  net: number;
  rows: ChangedRow[];
  /** items in use without a name */
  unnamed: number;
  /** the tab's snapshots, newest first */
  options: SnapshotSummary[];
}

/** The stored tabs, and the snapshot of one of them that is on screen. */
export function useTabView(
  { store, unitPrice, lastRead }: StashRecorder,
  openSession: ComputedRef<StashSession | null>,
) {
  /** tab picked in the sidebar; a new read switches to the tab that was read */
  const selectedTab = shallowRef<string | null>(null);
  /** "All tabs" is picked in the sidebar */
  const showAll = shallowRef(false);
  /** per tab: index of the snapshot being viewed (default: the latest) */
  const viewIdx = ref<Record<string, number>>({});

  function valueOf(tab: string, snap: StashSnapshot): number {
    return snapshotValue(tab, snap, store.nameOf, unitPrice) ?? 0;
  }

  /** tab -> its snapshots, oldest first; only tabs with at least one */
  const histories = computed(() => {
    const history = store.data.value?.history ?? {};
    return STASH_TAB_TYPES.filter((tab) => history[tab]?.length).map(
      (tab) => [tab, history[tab]] as const,
    );
  });

  /** Stored tabs in stash-type order, with their latest value. */
  const tabList = computed(() =>
    histories.value.map(([tab, snaps]) => ({
      tab,
      label: tabLabel(tab),
      total: valueOf(tab, snaps[snaps.length - 1]),
      inSession: !!openSession.value?.tabs[tab],
    })),
  );

  const grandTotal = computed(() =>
    tabList.value.reduce((a, entry) => a + entry.total, 0),
  );

  /** Every item across the stored tabs at their latest snapshots, most valuable first. */
  const allRows = computed(() => {
    const rows = histories.value.flatMap(([tab, snaps]) => {
      const latest = snaps[snaps.length - 1];
      const approx = new Set(latest.approx);
      return Object.entries(latest.counts).map(([key, count]): TabItemRow => {
        const name = store.nameOf(tab, key, latest);
        const p = unitPrice(name);
        return {
          tab,
          key,
          name,
          icon: iconOf(name),
          count,
          approx: approx.has(key),
          div: p != null ? p * count : null,
        };
      });
    });
    return rows.sort(
      (a, b) => (b.div ?? -1) - (a.div ?? -1) || b.count - a.count,
    );
  });

  /** The tab picked in the sidebar (or last read), else the most recently read stored tab. */
  const viewTab = computed(() => {
    const picked = selectedTab.value;
    if (picked && histories.value.some(([tab]) => tab === picked))
      return picked;
    let best: string | null = null;
    let bestAt = -1;
    for (const [tab, snaps] of histories.value) {
      const at = snaps[snaps.length - 1].at;
      if (at > bestAt) {
        best = tab;
        bestAt = at;
      }
    }
    return best;
  });

  /**
   * Value and change of every kept snapshot of the viewed tab, newest first. Depends only
   * on history and prices: picking a snapshot or the clock advancing reuses it.
   */
  const snapshotSummaries = computed<SnapshotSummary[]>(() => {
    const tab = viewTab.value;
    const snapshots = tab ? (store.data.value?.history[tab] ?? []) : [];
    const totals = snapshots.map((s) => valueOf(tab!, s));
    return snapshots
      .map((s, i) => ({
        idx: i,
        at: s.at,
        total: totals[i],
        net: i > 0 ? totals[i] - totals[i - 1] : null,
      }))
      .reverse();
  });

  const view = computed<TabView | null>(() => {
    const tab = viewTab.value;
    const snapshots = tab ? (store.data.value?.history[tab] ?? []) : [];
    if (!tab || !snapshots.length) return null;
    const latest = snapshots.length - 1;
    const idx = Math.min(viewIdx.value[tab] ?? latest, latest);
    // each snapshot is compared with the one just before it
    const cur = snapshots[idx];
    const prev = idx > 0 ? snapshots[idx - 1] : null;
    const rows = changedRows(tab, prev, cur);
    const summary = snapshotSummaries.value.find((s) => s.idx === idx)!;
    return {
      tab,
      idx,
      at: cur.at,
      prev,
      total: summary.total,
      rows,
      unnamed: rows.filter((r) => !r.name && r.count > 0).length,
      net: summary.net ?? 0,
      options: snapshotSummaries.value,
    };
  });

  function changedRows(
    tab: string,
    prev: StashSnapshot | null,
    cur: StashSnapshot,
  ): ChangedRow[] {
    const approx = new Set(cur.approx);
    const changes = compareSnapshots(tab, prev, cur, store.nameOf);
    const rows = changes.map(({ key, name, count, n }) => {
      const countDelta = prev ? n : 0;
      const p = unitPrice(name);
      return {
        key,
        name,
        icon: iconOf(name),
        count,
        approx: approx.has(key),
        countDelta,
        div: p != null ? p * count : null,
        delta: p != null ? p * countDelta : null,
      };
    });
    return rows.sort(
      (a, b) =>
        (b.div ?? -1) - (a.div ?? -1) ||
        Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0) ||
        b.count - a.count,
    );
  }

  /** Slots of the last read that kept their previous count, by reason. */
  const missedSlots = computed<MissedSlots>(() => {
    const read = lastRead.value;
    const v = view.value;
    // only meaningful while looking at the snapshot that read was merged into
    if (!read || !v || read.tab !== v.tab || v.idx !== v.options.length - 1)
      return { covered: 0, unreadable: 0 };
    return countMissed(read);
  });

  function selectTab(tab: string) {
    selectedTab.value = tab;
    showAll.value = false;
  }

  function pickSnapshot(tab: string, idx: number) {
    viewIdx.value = { ...viewIdx.value, [tab]: idx };
  }

  /** Show a tab at its latest snapshot. */
  function showLatest(tab: string) {
    selectTab(tab);
    viewIdx.value = Object.fromEntries(
      Object.entries(viewIdx.value).filter(([k]) => k !== tab),
    );
  }

  function reset() {
    selectedTab.value = null;
    showAll.value = false;
    viewIdx.value = {};
  }

  return {
    showAll,
    tabList,
    grandTotal,
    allRows,
    view,
    missedSlots,
    selectTab,
    pickSnapshot,
    showLatest,
    reset,
  };
}
