<template>
  <div class="flex min-w-0 flex-1 flex-col gap-1">
    <div class="flex items-baseline gap-2">
      <span class="font-bold">{{ tabLabel(view.tab) }}</span>
      <span>{{ fmt(view.total) }}</span>
      <template v-if="view.prev">
        <span :class="signClass(view.net)">{{ fmt(view.net, true) }}</span>
      </template>
      <span class="ml-auto whitespace-nowrap text-gray-400">{{
        ago(view.at, now)
      }}</span>
    </div>
    <select
      v-if="view.options.length > 1"
      class="rounded bg-gray-800 px-1"
      :value="view.idx"
      :title="t(':snapshot')"
      @change="pick"
    >
      <option v-for="opt in view.options" :key="opt.idx" :value="opt.idx">
        {{ optionLabel(opt) }}
      </option>
    </select>
    <div v-if="view.prev" class="text-gray-400">
      {{ t(":vs_previous", [span(view.at - view.prev.at)]) }}
    </div>
    <div v-if="unchanged && unchanged.tab === view.tab" class="text-gray-400">
      {{ t(":unchanged", [ago(unchanged.at, now)]) }}
    </div>
    <div v-if="missed.covered" class="text-orange-400">
      {{ t(":hidden", [missed.covered]) }}
    </div>
    <div v-if="missed.unreadable" class="text-orange-400">
      {{ t(":unreadable", [missed.unreadable]) }}
    </div>
    <div v-if="view.unnamed" class="text-gray-400">
      {{ t(":unnamed", [view.unnamed]) }}
    </div>
    <div class="flex max-h-[50vh] flex-col overflow-y-auto">
      <div
        v-for="row in view.rows"
        :key="row.key"
        class="flex items-center gap-2 py-0.5"
        :class="{ 'opacity-50': row.count === 0 }"
      >
        <ItemCell :slot-key="row.key" :name="row.name" :icon="row.icon" />
        <span class="w-24 whitespace-nowrap text-right text-gray-400">
          <span v-if="row.countDelta" :class="signClass(row.countDelta)"
            >({{ row.countDelta > 0 ? "+" : "" }}{{ row.countDelta }})</span
          >
          <span :title="row.approx ? t(':approx_title') : undefined"
            >×{{ row.approx ? "~" : "" }}{{ row.count }}</span
          >
        </span>
        <span
          class="w-20 whitespace-nowrap text-right"
          :title="row.approx ? t(':approx_title') : undefined"
          >{{ row.approx && row.div != null ? "~" : ""
          }}{{ row.div != null ? fmt(row.div) : "—" }}</span
        >
        <span
          v-if="view.prev"
          class="w-20 whitespace-nowrap text-right"
          :class="signClass(row.delta ?? 0)"
          >{{ row.delta ? fmt(row.delta, true) : "" }}</span
        >
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import ItemCell from "./ItemCell.vue";
import { clockTime, signClass, span, tabLabel, useStashLabels } from "./labels";
import type { MissedSlots } from "./reads";
import type { SnapshotSummary, TabView } from "./useTabView";

const props = defineProps<{
  view: TabView;
  missed: MissedSlots;
  /** set when the last read changed nothing */
  unchanged: { tab: string; at: number } | null;
  now: number;
}>();
const emit = defineEmits<{ (e: "pick", idx: number): void }>();
const { t, fmt, ago } = useStashLabels();

const pick = (e: Event) =>
  emit("pick", Number((e.target as HTMLSelectElement).value));

function optionLabel(s: SnapshotSummary): string {
  const parts = [clockTime(s.at), ago(s.at, props.now), fmt(s.total)];
  if (s.net != null) parts.push(fmt(s.net, true));
  return parts.join(" · ");
}
</script>
