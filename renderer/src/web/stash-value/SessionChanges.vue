<template>
  <div class="flex gap-2 border-t border-gray-700 pt-1">
    <div
      class="flex max-h-[50vh] w-40 shrink-0 flex-col gap-px overflow-y-auto"
    >
      <button
        v-for="item in sessions"
        :key="item.idx"
        class="flex shrink-0 flex-wrap items-baseline gap-x-1 rounded px-1.5 py-0.5 text-left"
        :class="
          item.idx === card.idx
            ? 'bg-gray-700'
            : 'text-gray-400 hover:bg-gray-800'
        "
        @click="emit('select', item.idx)"
      >
        <span class="truncate">{{ dateTime(item.at) }}</span>
        <span
          class="ml-auto whitespace-nowrap text-xs"
          :class="signClass(item.net)"
          >{{ fmt(item.net, true) }}</span
        >
        <span
          v-if="item.worth != null"
          class="w-full truncate text-xs text-gray-500"
          :title="t(':session_worth_title')"
          >{{ t(":net_worth") }} {{ fmt(item.worth) }}</span
        >
      </button>
    </div>
    <div class="flex max-h-[50vh] min-w-0 flex-1 flex-col overflow-y-auto">
      <div class="flex gap-2 pb-0.5 text-xs text-gray-500">
        <span class="w-6 shrink-0"></span>
        <span class="flex-1">{{ t(":col_item") }}</span>
        <span class="w-24">{{ t(":col_tab") }}</span>
        <span class="w-16 text-right">{{ t(":col_count") }}</span>
        <span class="w-16 text-right">{{ t(":col_price") }}</span>
        <span class="w-20 text-right">{{ t(":col_change") }}</span>
        <span class="w-5"></span>
      </div>
      <div v-if="!card.rows.length" class="text-gray-500">
        {{ t(":no_changes") }}
      </div>
      <div
        v-for="row in card.rows"
        :key="`${row.tab}|${row.key}`"
        class="flex items-center gap-2 py-0.5"
        :class="{
          'opacity-40': row.excluded || card.excludedTabs.has(row.tab),
        }"
      >
        <ItemCell
          :slot-key="row.key"
          :name="row.name"
          :icon="iconOf(row.name)"
          :struck="row.excluded"
        />
        <span class="w-24 truncate text-gray-400">{{ tabLabel(row.tab) }}</span>
        <span
          class="w-16 whitespace-nowrap text-right"
          :class="signClass(row.n)"
          :title="row.approx ? t(':approx_title') : undefined"
          >{{ row.approx ? "~" : "" }}{{ row.n > 0 ? "+" : ""
          }}{{ row.n }}</span
        >
        <span class="w-16 whitespace-nowrap text-right text-gray-400">{{
          row.price != null ? fmt(row.price) : "—"
        }}</span>
        <span
          class="w-20 whitespace-nowrap text-right"
          :class="signClass(row.change ?? 0)"
          >{{ row.change != null ? fmt(row.change, true) : "—" }}</span
        >
        <button
          class="w-5 text-gray-600 hover:text-gray-200"
          :title="t(row.excluded ? ':include_row' : ':exclude_row')"
          @click="emit('toggle-row', row.tab, row.key)"
        >
          <i :class="row.excluded ? 'fas fa-undo' : 'fas fa-times'"></i>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import ItemCell from "./ItemCell.vue";
import { dateTime, signClass, tabLabel, useStashLabels } from "./labels";
import type { SessionCard, SessionListItem } from "./useSessionCard";
import { iconOf } from "./useUnitPrices";

defineProps<{ card: SessionCard; sessions: SessionListItem[] }>();
const emit = defineEmits<{
  (e: "select", idx: number): void;
  (e: "toggle-row", tab: string, key: string): void;
}>();
const { t, fmt } = useStashLabels();
</script>
