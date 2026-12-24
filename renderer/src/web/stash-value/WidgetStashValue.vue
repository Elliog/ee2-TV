<template>
  <Widget
    :config="config"
    move-handles="tl"
    :inline-edit="false"
    :removable="false"
  >
    <div
      class="widget-default-style flex flex-col gap-1 p-2"
      style="width: 48rem"
    >
      <div class="flex items-baseline gap-2">
        <span class="font-bold">{{ t(":name") }}</span>
        <span class="text-lg font-bold" :title="t(':net_worth')">{{
          fmt(grandTotal)
        }}</span>
        <span class="truncate text-gray-400" :title="t(':league_title')">{{
          league
        }}</span>
        <div class="ml-auto flex gap-px rounded bg-gray-800 p-px">
          <button
            v-for="m in modes"
            :key="m"
            class="rounded px-2"
            :class="mode === m ? 'bg-gray-600' : 'text-gray-400'"
            @click="mode = m"
          >
            {{ t(`:mode_${m}`) }}
          </button>
        </div>
        <CloseButton @click="wm.hide(config.wmId)" />
      </div>

      <div v-if="problem" class="rounded bg-red-900 px-2 py-1">
        {{ t(`:history_${problem}`) }}
      </div>
      <div v-if="saveFailed" class="rounded bg-red-900 px-2 py-1">
        {{ t(":save_failed") }}
      </div>
      <div v-if="restoredFrom != null" class="text-orange-400">
        {{ t(":history_restored", [dateTime(restoredFrom)]) }}
      </div>
      <div v-if="backupFailed" class="text-orange-400">
        {{ t(":backup_failed") }}
      </div>
      <div v-if="error" class="rounded bg-red-900 px-2 py-1">{{ error }}</div>
      <div v-else-if="lastRead && !lastRead.tab" class="text-orange-400">
        {{ t(lastRead.method === "area" ? ":no_area" : ":no_tab") }}
      </div>
      <div v-else-if="!tabList.length && !problem" class="text-gray-400">
        {{ t(":hint") }}
      </div>

      <!-- the session picked in the list, else the latest -->
      <SessionCard
        v-if="card"
        :card="card"
        :now="now"
        @end="sessions.end"
        @clock="sessions.setClock"
        @toggle-tab="sessions.toggleTab"
      />

      <!-- Sessions: every session, and the changes of the one picked -->
      <SessionChanges
        v-if="mode === 'sessions' && card"
        :card="card"
        :sessions="sessionList"
        @select="selectedSession = $event"
        @toggle-row="sessions.toggleRow"
      />

      <!-- Tabs: stored tabs, and every item in them or one tab's snapshots -->
      <div
        v-if="mode === 'tabs' && tabList.length"
        class="flex gap-2 border-t border-gray-700 pt-1"
      >
        <div class="flex w-32 shrink-0 flex-col gap-px">
          <button
            class="flex flex-col rounded px-1.5 py-0.5 text-left"
            :class="showAll ? 'bg-gray-700' : 'text-gray-400 hover:bg-gray-800'"
            @click="showAll = true"
          >
            <span class="truncate">{{ t(":all_tabs") }}</span>
            <span class="text-xs text-gray-400">{{ fmt(grandTotal) }}</span>
          </button>
          <button
            v-for="entry in tabList"
            :key="entry.tab"
            class="flex flex-col rounded px-1.5 py-0.5 text-left"
            :class="
              !showAll && view && entry.tab === view.tab
                ? 'bg-gray-700'
                : 'text-gray-400 hover:bg-gray-800'
            "
            @click="tabs.selectTab(entry.tab)"
          >
            <span class="flex items-center gap-1 truncate"
              >{{ entry.label
              }}<span
                v-if="entry.inSession"
                class="h-1.5 w-1.5 shrink-0 rounded-full bg-green-400"
                :title="t(':in_session')"
              ></span
            ></span>
            <span class="text-xs text-gray-400">{{ fmt(entry.total) }}</span>
          </button>
        </div>

        <!-- every item across the stored tabs, at their latest snapshots -->
        <AllItems v-if="showAll" :rows="allRows" />
        <TabSnapshot
          v-else-if="view"
          :view="view"
          :missed="missedSlots"
          :unchanged="unchanged"
          :now="now"
          @pick="tabs.pickSnapshot(view!.tab, $event)"
        />
      </div>
    </div>
  </Widget>
</template>

<script lang="ts">
import type { WidgetSpec } from "@/web/overlay/interfaces";

export default {
  widget: {
    type: "stash-value",
    // one widget: every copy would handle every read (see tv-widgets.ts)
    instances: "single",
    trNameKey: "stash_value.name",
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, shallowRef } from "vue";
import CloseButton from "@/web/overlay/CloseButton.vue";
import Widget from "@/web/overlay/Widget.vue";
import type { StashValueWidget, WidgetManager } from "@/web/overlay/interfaces";
import AllItems from "./AllItems.vue";
import SessionCard from "./SessionCard.vue";
import SessionChanges from "./SessionChanges.vue";
import TabSnapshot from "./TabSnapshot.vue";
import { dateTime, useStashLabels } from "./labels";
import { useLabelClock } from "./useLabelClock";
import { useSessionCard } from "./useSessionCard";
import { useStashRecorder } from "./useStashRecorder";
import { useTabView } from "./useTabView";
import { initConfig } from "./widget-config";

const props = defineProps<{ config: StashValueWidget }>();
const wm = inject<WidgetManager>("wm")!;
const { t, fmt } = useStashLabels();
initConfig(props.config);

const modes = ["tabs", "sessions"] as const;
const mode = shallowRef<(typeof modes)[number]>("tabs");
/** clock for the "ago" labels and session expiry; advanced only when something changes */
const now = shallowRef(Date.now());

const recorder = useStashRecorder(() => props.config, now, {
  read(tab) {
    if (tab) {
      tabs.showLatest(tab);
      sessions.selected.value = null;
    }
    wm.show(props.config.wmId);
    wm.bringToTop(props.config.wmId);
  },
  leagueChange() {
    tabs.reset();
    sessions.selected.value = null;
  },
});
const { lastRead, error, unchanged } = recorder;
const { league, problem, restoredFrom, saveFailed, backupFailed } =
  recorder.store;

const sessions = useSessionCard(recorder, now);
const { card, list: sessionList, selected: selectedSession } = sessions;

const tabs = useTabView(recorder, sessions.open);
const { showAll, tabList, grandTotal, allRows, view, missedSlots } = tabs;

const shownTimes = computed(() => {
  const times: number[] = [];
  if (view.value) times.push(...view.value.options.map((s) => s.at));
  if (unchanged.value) times.push(unchanged.value.at);
  for (const tb of card.value?.tabs ?? []) {
    if (tb.stale && tb.since != null) times.push(tb.since);
  }
  return times;
});
useLabelClock(now, wm.active, shownTimes, sessions.expiry);
</script>
