<template>
  <div class="flex max-h-[50vh] min-w-0 flex-1 flex-col overflow-y-auto">
    <div
      v-for="row in rows"
      :key="`${row.tab}|${row.key}`"
      class="flex items-center gap-2 py-0.5"
    >
      <ItemCell :slot-key="row.key" :name="row.name" :icon="row.icon" />
      <span class="w-24 truncate text-gray-400">{{ tabLabel(row.tab) }}</span>
      <span
        class="w-20 whitespace-nowrap text-right text-gray-400"
        :title="row.approx ? t(':approx_title') : undefined"
        >×{{ row.approx ? "~" : "" }}{{ row.count }}</span
      >
      <span
        class="w-20 whitespace-nowrap text-right"
        :title="row.approx ? t(':approx_title') : undefined"
        >{{ row.approx && row.div != null ? "~" : ""
        }}{{ row.div != null ? fmt(row.div) : "—" }}</span
      >
    </div>
  </div>
</template>

<script setup lang="ts">
import ItemCell from "./ItemCell.vue";
import { tabLabel, useStashLabels } from "./labels";
import type { TabItemRow } from "./useTabView";

defineProps<{ rows: TabItemRow[] }>();
const { t, fmt } = useStashLabels();
</script>
