<template>
  <img
    v-if="found.icon || feedIcon"
    :src="found.icon || feedIcon"
    :title="found.name"
    class="object-contain"
  />
  <span
    v-else
    :title="found.name"
    class="flex items-center justify-center rounded bg-gray-800 text-xs font-semibold text-gray-400"
    >{{ found.name.charAt(0) }}</span
  >
</template>

<script setup lang="ts">
import { computed } from "vue";
import { itemByPriceName } from "@/web/market-prices/item-lookup";

const props = defineProps<{
  name: string;
  /** Used when the app has no picture for this item. */
  feedIcon?: string;
}>();

const found = computed(() => itemByPriceName(props.name));
</script>
