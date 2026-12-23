<template>
  <span
    v-if="quality"
    class="flex items-baseline gap-x-1 whitespace-nowrap text-xs leading-4"
  >
    <span
      v-if="quality.valued"
      class="rounded px-1"
      :class="
        quality.valued.key
          ? 'bg-yellow-500 text-gray-900'
          : 'bg-green-700 text-gray-100'
      "
      :title="quality.valued.why"
      >{{ t(quality.valued.key ? ":key" : ":valued") }}</span
    >
    <span
      class="rounded border px-1"
      :class="{
        'border-green-500 text-green-300': quality.level === 'great',
        'border-orange-400 text-orange-400': quality.level === 'good',
        'border-gray-700 text-gray-400': quality.level === 'plain',
      }"
      :title="t(':range')"
      >{{ quality.percent }}%</span
    >
  </span>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ParsedItem } from "@/parser";
import { useI18nNs } from "@/web/i18n";
import type { StatFilter } from "./interfaces";
import { rollQuality, useValuedRolls } from "./unique-rolls";

const props = defineProps<{ filter: StatFilter; item: ParsedItem }>();
const { t } = useI18nNs("unique_rolls");
const rolls = useValuedRolls();
const quality = computed(() =>
  rollQuality(rolls.value, props.item, props.filter),
);
</script>
