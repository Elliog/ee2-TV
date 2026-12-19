<template>
  <Widget :config="config" move-handles="corners" :inline-edit="false">
    <div class="widget-default-style flex flex-col gap-1.5 p-2 text-gray-100" style="width: 22rem">
      <div class="flex items-center justify-between">
        <span class="font-semibold">{{ t(":name") }}</span>
        <span class="text-xs text-gray-500">{{ statusText }}</span>
      </div>
      <div class="flex gap-1.5">
        <select v-model="config.category" class="rounded bg-gray-800 px-1 py-0.5 text-sm">
          <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.label }}</option>
        </select>
        <input
          v-model="config.search"
          class="min-w-0 flex-1 rounded bg-gray-800 px-1.5 py-0.5 text-sm"
          :placeholder="t(':search')"
          @mousedown.stop
        />
      </div>
      <div class="overflow-y-auto" style="max-height: 50vh">
        <div
          v-for="row in rows"
          :key="row.name"
          class="flex items-baseline justify-between gap-2 border-b border-gray-800 py-0.5"
        >
          <span class="min-w-0 truncate text-sm">{{ row.name }}</span>
          <span class="shrink-0 font-semibold text-gray-200">{{ format(row.value) }}</span>
        </div>
        <div v-if="!rows.length" class="py-2 text-sm text-gray-500">
          {{ loading ? t(":loading") : t(":empty") }}
        </div>
      </div>
    </div>
  </Widget>
</template>

<script lang="ts">
import type { WidgetSpec } from "../overlay/interfaces";

export default {
  widget: {
    type: "market-prices",
    instances: "multi",
    trNameKey: "market_prices.name",
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef, watch } from "vue";
import Widget from "../overlay/Widget.vue";
import type { MarketPricesWidget, WidgetManager } from "../overlay/interfaces";
import { useI18nNs } from "@/web/i18n";
import { displayRounding, usePoeninja } from "@/web/background/Prices";
import { ALL, CATEGORY_LABELS, categoryOptions, marketRows } from "./market";

const FEED_TYPES = Object.keys(CATEGORY_LABELS);

const props = defineProps<{ config: MarketPricesWidget }>();
const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("market_prices");
const { getFlatPriceEntries, queuePricesFetch, autoCurrency, initialLoading } = usePoeninja();

if (props.config.wmFlags[0] === "uninitialized") {
  props.config.anchor = { pos: "tl", x: 60, y: 15 };
  props.config.wmTitle = "";
  props.config.wmFlags = ["invisible-on-blur"];
  props.config.category = "Currency";
  props.config.search = "";
  wm.show(props.config.wmId);
}
props.config.category ??= "Currency";
props.config.search ??= "";

// The price feed lives in a plain (non-reactive) variable inside usePoeninja,
// so the list is re-read on a short timer while the overlay is in front, and
// a fetch is requested each time it comes to the front (usePoeninja throttles).
const tick = shallowRef(0);
let timer: ReturnType<typeof setInterval> | null = null;
watch(
  () => wm.active.value,
  (active) => {
    if (active) {
      queuePricesFetch();
      tick.value++;
      timer ??= setInterval(() => tick.value++, 2000);
    } else if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  },
  { immediate: true },
);
onUnmounted(() => {
  if (timer !== null) clearInterval(timer);
});

const loading = computed(() => initialLoading());

// Only categories that actually have entries in the current feed are offered.
const availableTypes = computed(() => {
  if (tick.value < 0) return [];
  return FEED_TYPES.filter((type) => getFlatPriceEntries([type]).length > 0);
});

const categories = computed(() => categoryOptions(availableTypes.value));

const rows = computed(() => {
  if (tick.value < 0) return [];
  const types = props.config.category === ALL ? FEED_TYPES : [props.config.category];
  return marketRows(getFlatPriceEntries(types), props.config.search, 200);
});

const statusText = computed(() => (loading.value ? t(":loading") : `${rows.value.length}`));

function format(divine: number): string {
  const v = autoCurrency(divine);
  return `${displayRounding(v.min, false, true)} ${v.currency}`;
}
</script>
