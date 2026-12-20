<template>
  <div
    class="absolute inset-0 z-10 flex flex-col gap-1 rounded bg-gray-800 p-2"
    @keydown.esc="emit('close')"
  >
    <div class="flex items-center gap-2">
      <input
        ref="search"
        v-model="query"
        type="text"
        class="w-full rounded bg-gray-900 px-1"
        :placeholder="t(':pick_search')"
        @mousedown.stop
      />
      <button
        type="button"
        class="rounded bg-gray-700 px-2 text-xs hover:bg-gray-600"
        @click="emit('pick', '')"
      >
        {{ t(":pick_none") }}
      </button>
      <button
        type="button"
        class="px-1 text-gray-400 hover:text-gray-100"
        @click="emit('close')"
      >
        <i class="fas fa-times"></i>
      </button>
    </div>
    <div class="grid grid-cols-6 gap-1 overflow-y-auto">
      <button
        v-for="tr in shown"
        :key="tr.id"
        type="button"
        class="flex flex-col rounded border border-gray-700 hover:border-gray-400"
        @click="emit('pick', tr.id)"
      >
        <TroopPortrait :troop="tr" :src="images[tr.portrait]" />
        <span class="truncate px-0.5 text-[0.65rem] leading-tight">{{
          tr.name
        }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
import { useI18nNs } from "@/web/i18n";
import TroopPortrait from "./TroopPortrait.vue";
import type { Troop } from "./data";

const props = defineProps<{
  troops: Troop[];
  images: Record<string, string>;
}>();
const emit = defineEmits<{
  (e: "pick", troopId: string): void;
  (e: "close"): void;
}>();
const { t } = useI18nNs("army_check");

const query = shallowRef("");
const search = ref<HTMLInputElement | null>(null);
onMounted(() => search.value?.focus());

/** Regular troops only: the rank arrow picks Veteran / Elite. */
const shown = computed(() => {
  const q = query.value.trim().toLowerCase();
  return props.troops
    .filter((tr) => tr.rank === "Regular" && tr.name.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
});
</script>
