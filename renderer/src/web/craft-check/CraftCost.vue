<template>
  <span class="flex shrink-0 items-center gap-0.5 font-semibold">
    {{ total.text }}<img :src="total.icon" class="h-4 w-4" />
    <span
      v-if="cost.missing"
      class="text-yellow-500"
      :title="`${cost.missing} × ${t(':no_price')}`"
      >+ ?</span
    >
  </span>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import type { useCurrencyPrices } from "./prices";

const props = defineProps<{
  names: string[];
  prices: ReturnType<typeof useCurrencyPrices>;
}>();
const { t } = useI18nNs("craft_check");

const cost = computed(() => props.prices.costOf(props.names));
const total = computed(() => props.prices.money(cost.value.ex));
</script>
