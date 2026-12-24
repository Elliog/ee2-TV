<template>
  <div class="flex flex-col gap-0.5 rounded border border-gray-700 px-2 py-1">
    <div class="flex items-center gap-2">
      <span class="font-bold">{{ t(":session") }}</span>
      <span
        v-if="card.open"
        class="rounded bg-green-900 px-1 text-xs text-green-300"
        >{{ t(":session_open") }}</span
      >
      <span v-else class="text-gray-400">{{
        dateTime(card.session.openedAt)
      }}</span>
      <span
        v-if="card.perHour != null"
        class="ml-auto text-lg"
        :class="signClass(card.perHour)"
        >{{ fmt(card.perHour, true) }}{{ t(":per_hour") }}</span
      >
      <button
        v-if="card.open"
        class="btn"
        :class="{ 'ml-auto': card.perHour == null }"
        @click="emit('end')"
      >
        {{ t(":end_session") }}
      </button>
    </div>
    <div class="flex items-baseline gap-3">
      <span v-if="card.start != null" class="text-gray-400">
        {{ clockTime(card.start) }} → {{ clockTime(card.end) }} ·
        {{ span(card.end - card.start) }}
      </span>
      <span v-else class="text-gray-400">{{ t(":no_clock") }}</span>
      <template v-if="card.start != null || card.revenue || card.cost">
        <span class="ml-auto text-gray-400">{{ t(":revenue") }}</span>
        <span class="text-green-400">{{ fmt(card.revenue) }}</span>
        <span class="text-gray-400">{{ t(":cost") }}</span>
        <span class="text-red-400">{{ fmt(card.cost) }}</span>
        <span class="text-gray-400">{{ t(":net") }}</span>
        <span :class="signClass(card.net)">{{ fmt(card.net, true) }}</span>
      </template>
    </div>
    <div
      v-if="card.session.clockTab && card.start != null"
      class="text-gray-400"
    >
      {{
        t(":timed_from", [
          tabLabel(card.session.clockTab),
          clockTime(card.start),
        ])
      }}
    </div>
    <div class="flex flex-wrap gap-1">
      <div
        v-for="tb in card.tabs"
        :key="tb.tab"
        class="flex items-center gap-1.5 rounded bg-gray-800 px-1.5"
      >
        <span :class="{ 'text-gray-400 line-through': tb.excluded }">{{
          tabLabel(tb.tab)
        }}</span>
        <span
          v-if="tb.isNew"
          class="text-gray-400"
          :title="t(':tab_new_title')"
          >{{ t(":tab_new") }}</span
        >
        <span v-else-if="tb.missing" class="text-orange-400">{{
          t(":tab_missing")
        }}</span>
        <span
          v-else
          :class="tb.excluded ? 'text-gray-400' : signClass(tb.net)"
          >{{ fmt(tb.net, true) }}</span
        >
        <span
          v-if="tb.stale && tb.since != null"
          class="text-orange-400"
          :title="t(':tab_stale_title')"
          >{{ t(":tab_stale", [ago(tb.since, now)]) }}</span
        >
        <i
          v-if="tb.tab === card.session.clockTab"
          class="fas fa-stopwatch text-gray-300"
          :title="t(':clock_tab')"
        ></i>
        <button
          v-else-if="tb.since != null"
          class="text-gray-500 hover:text-gray-200"
          :title="t(':time_from_tab')"
          @click="emit('clock', tb.tab)"
        >
          <i class="fas fa-stopwatch"></i>
        </button>
        <button
          v-if="!tb.isNew"
          class="text-gray-500 hover:text-gray-200"
          :title="t(tb.excluded ? ':include_tab' : ':exclude_tab')"
          @click="emit('toggle-tab', tb.tab)"
        >
          <i :class="tb.excluded ? 'fas fa-eye' : 'fas fa-eye-slash'"></i>
        </button>
      </div>
    </div>
    <div v-if="card.notRead.length" class="text-gray-400">
      {{ t(":not_read", [card.notRead.map(tabLabel).join(", ")]) }}
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  clockTime,
  dateTime,
  signClass,
  span,
  tabLabel,
  useStashLabels,
} from "./labels";
import type { SessionCard } from "./useSessionCard";

defineProps<{ card: SessionCard; now: number }>();
const emit = defineEmits<{
  (e: "end"): void;
  (e: "clock" | "toggle-tab", tab: string): void;
}>();
const { t, fmt, ago } = useStashLabels();
</script>
