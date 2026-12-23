<template>
  <div v-if="quality" class="flex gap-x-3 border-b border-gray-700 pb-1">
    <span>
      {{ t(":quality") }}
      <span class="font-semibold">{{ quality.all }}%</span>
    </span>
    <span v-if="quality.valued !== null" class="text-gray-400">
      {{ t(":key_quality") }}
      <span class="font-semibold text-gray-100">{{ quality.valued }}%</span>
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ParsedItem } from "@/parser";
import { useI18nNs } from "@/web/i18n";
import type { StatFilter } from "./interfaces";
import { itemQuality, useValuedRolls } from "./unique-rolls";

const props = defineProps<{ stats: StatFilter[]; item: ParsedItem }>();
const { t } = useI18nNs("unique_rolls");
const rolls = useValuedRolls();
const quality = computed(() =>
  itemQuality(rolls.value, props.item, props.stats),
);
</script>
