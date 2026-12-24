<template>
  <Widget
    :config="config"
    move-handles="corners"
    :inline-edit="false"
    :removable="false"
  >
    <div class="widget-default-style flex flex-col gap-1.5 p-2 text-gray-100" style="width: 26rem">
      <!-- Header: what one divine buys. -->
      <div class="flex h-6 items-center gap-2 text-sm">
        <span class="flex items-center gap-1">1 <img src="/images/divine.png" class="h-5 w-5" /> =</span>
        <span v-for="r in rates" :key="r.img" class="flex items-center gap-0.5 font-semibold">
          {{ r.text }}<img :src="r.img" class="h-5 w-5" />
        </span>
        <span class="ml-auto text-xs text-gray-400">{{ loading && rows.length ? t(":loading") : categoryLabel }}</span>
        <CloseButton @click="wm.hide(config.wmId)" />
      </div>

      <!-- Categories as icons; the name is in the tooltip. -->
      <div class="flex flex-wrap gap-0.5">
        <button
          v-for="c in categories"
          :key="c.id"
          type="button"
          :title="c.label"
          class="flex h-8 w-8 items-center justify-center rounded border"
          :class="
            config.category === c.id
              ? 'border-blue-400 bg-gray-700'
              : 'border-gray-700 hover:border-gray-500 hover:bg-gray-800'
          "
          @click="config.category = c.id"
        >
          <span v-if="c.id === ALL" class="text-xs font-semibold">{{ t(":all") }}</span>
          <i v-else-if="c.id === FAV" class="fas fa-star text-yellow-400"></i>
          <img v-else-if="c.icon" :src="c.icon" class="max-h-7 max-w-7" />
          <span v-else class="text-xs font-semibold text-gray-400">{{ c.label.slice(0, 2) }}</span>
        </button>
      </div>

      <input
        v-model="config.search"
        class="rounded bg-gray-800 px-1.5 py-0.5 text-sm"
        :placeholder="t(':search')"
        @mousedown.stop
      />

      <div class="overflow-y-auto" style="max-height: 55vh">
        <!-- Hovering a row swaps its name for the same price in the other
             currencies, computed locally from the feed (no request). -->
        <div
          v-for="row in rows"
          :key="row.name"
          class="flex items-center gap-2 border-b border-gray-800 py-0.5 hover:bg-gray-800"
          @mouseenter="hovered = row.name"
          @mouseleave="hovered = null"
        >
          <img
            v-if="iconFor(row.baseName) || row.icon"
            :src="iconFor(row.baseName) || row.icon"
            class="h-7 w-7 shrink-0 object-contain"
          />
          <span
            v-else
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-gray-800 text-xs font-semibold text-gray-400"
            >{{ row.baseName.charAt(0) }}</span
          >
          <span
            v-if="hovered === row.name"
            class="flex min-w-0 flex-1 items-center justify-end gap-1.5 whitespace-nowrap text-sm text-gray-300"
          >
            <span v-for="c in otherPrices(row.value)" :key="c.img" class="flex shrink-0 items-center gap-0.5">
              {{ c.text }}<img :src="c.img" class="h-4 w-4" />
            </span>
          </span>
          <span v-else class="min-w-0 flex-1 truncate text-sm" :title="row.name">{{ row.name }}</span>
          <span class="flex shrink-0 items-center gap-0.5 font-semibold text-gray-100">
            {{ price(row.value).text }}<img :src="price(row.value).img" class="h-5 w-5" />
          </span>
          <svg v-if="row.sparkline" width="44" height="16" class="shrink-0">
            <polyline
              :points="sparkPoints(row.sparkline.data, 44, 16)"
              fill="none"
              stroke-width="1.5"
              :stroke="row.sparkline.totalChange >= 0 ? '#4ade80' : '#f87171'"
            />
          </svg>
          <span
            class="w-12 shrink-0 text-right text-xs"
            :title="t(':change_title')"
            :class="(row.sparkline?.totalChange ?? 0) >= 0 ? 'text-green-400' : 'text-red-400'"
            >{{ row.sparkline ? pct(row.sparkline.totalChange) : "" }}</span
          >
          <button
            type="button"
            class="shrink-0 px-0.5"
            :class="isFav(row.name) ? 'text-yellow-400' : 'text-gray-500 hover:text-gray-300'"
            :title="t(':favorites')"
            @click="toggleFav(row.name)"
          >
            <i class="fa-star" :class="isFav(row.name) ? 'fas' : 'far'"></i>
          </button>
        </div>
        <WidgetLoading v-if="!rows.length && loading" class="py-6 text-sm">{{ t(":loading") }}</WidgetLoading>
        <div v-else-if="!rows.length" class="py-2 text-sm text-gray-400">
          {{ config.category === FAV ? t(":fav_empty") : t(":empty") }}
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
    instances: "single",
    trNameKey: "market_prices.name",
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef, watch } from "vue";
import CloseButton from "../overlay/CloseButton.vue";
import Widget from "../overlay/Widget.vue";
import WidgetLoading from "../overlay/WidgetLoading.vue";
import type { MarketPricesWidget, WidgetManager } from "../overlay/interfaces";
import { useI18nNs } from "@/web/i18n";
import { MainProcess } from "@/web/background/IPC";
import { displayRounding, usePoeninja, type FlatPriceEntry } from "@/web/background/Prices";
import { itemByPriceName } from "./item-lookup";
import {
  ALL,
  CATEGORY_LABELS,
  FAV,
  categoryIconItem,
  categoryOptions,
  convert,
  marketRows,
  perDivine,
  sparkPoints,
} from "./market";

const FEED_TYPES = Object.keys(CATEGORY_LABELS);

const props = defineProps<{ config: MarketPricesWidget }>();
const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("market_prices");
const { getFlatPriceEntries, queuePricesFetch, autoCurrency, initialLoading } = usePoeninja();

if (props.config.wmFlags[0] === "uninitialized") {
  props.config.anchor = { pos: "tl", x: 60, y: 15 };
  props.config.wmFlags = ["invisible-on-blur"];
  props.config.category = "Currency";
  props.config.search = "";
}
props.config.category ??= "Currency";
props.config.search ??= "";
props.config.hotkey ??= null;
props.config.favorites ??= [];

// Hotkey: main flips the overlay; this makes sure the widget is the one shown.
const hotkeyController = MainProcess.onEvent("MAIN->CLIENT::widget-action", (e) => {
  if (e.target === `market-prices:${props.config.wmId}`) wm.show(props.config.wmId);
});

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
  hotkeyController.abort();
});

const loading = computed(() => initialLoading());

const iconCache = new Map<string, string>();
function iconFor(name: string): string {
  let icon = iconCache.get(name);
  if (icon === undefined) {
    icon = itemByPriceName(name).icon;
    iconCache.set(name, icon);
  }
  return icon;
}

const entriesByType = computed<Map<string, FlatPriceEntry[]>>(() => {
  if (tick.value < 0) return new Map();
  return new Map(
    FEED_TYPES.map((type) => [type, getFlatPriceEntries([type])] as const).filter(
      ([, entries]) => entries.length > 0,
    ),
  );
});

const categories = computed(() => {
  const types = [...entriesByType.value.keys()];
  const opts = categoryOptions(types).map((c) => {
    if (c.id === ALL) return { ...c, icon: "" };
    // Only entries that have an icon compete, so a category is never shown
    // by a missing picture.
    const withIcon = (entriesByType.value.get(c.id) ?? []).filter((e) => iconFor(e.name) || e.icon);
    const name = categoryIconItem(c.id, withIcon);
    const entry = withIcon.find((e) => e.name === name);
    return { ...c, icon: name ? iconFor(name) || entry?.icon || "" : "" };
  });
  return [opts[0], { id: FAV, label: t(":favorites"), icon: "" }, ...opts.slice(1)];
});

const categoryLabel = computed(
  () => categories.value.find((c) => c.id === props.config.category)?.label ?? "",
);

const rows = computed(() => {
  const all = [...entriesByType.value.entries()].flatMap(([type, entries]) =>
    entries.map((e) => ({ ...e, type })),
  );
  if (props.config.category === FAV) {
    const fav = new Set(props.config.favorites);
    return marketRows(all, props.config.search, 500).filter((r) => fav.has(r.name));
  }
  const entries = props.config.category === ALL ? all : all.filter((e) => e.type === props.config.category);
  return marketRows(entries, props.config.search, 200);
});

const rates = computed(() => {
  const currency = entriesByType.value.get("Currency") ?? [];
  const unit = (name: string) => currency.find((e) => e.name === name)?.primaryValue;
  return [
    { name: "Exalted Orb", img: "/images/exa.png" },
    { name: "Chaos Orb", img: "/images/chaos.png" },
    { name: "Orb of Annulment", img: "/images/annul.png" },
  ].map((c) => {
    const n = perDivine(unit(c.name));
    return { img: c.img, text: n === null ? "?" : displayRounding(n, false, true) };
  });
});

const CURRENCY_IMG: Record<string, string> = {
  div: "/images/divine.png",
  divine: "/images/divine.png",
  exalted: "/images/exa.png",
  chaos: "/images/chaos.png",
  annul: "/images/annul.png",
};

function currencyImg(id: string): string {
  return CURRENCY_IMG[id] ?? "/images/404.png";
}

function price(divine: number): { text: string; img: string } {
  const v = autoCurrency(divine);
  return { text: round(v.min), img: currencyImg(v.currency) };
}

/** Prices that one decimal would show as 0 or 0.1 are written as a fraction. */
function round(n: number): string {
  return displayRounding(n, n < 0.15, true);
}

// --- Hover: the same price in the other currencies -----------------------
const hovered = shallowRef<string | null>(null);

const UNITS = [
  { id: "divine", name: "Divine Orb", img: "/images/divine.png" },
  { id: "exalted", name: "Exalted Orb", img: "/images/exa.png" },
  { id: "chaos", name: "Chaos Orb", img: "/images/chaos.png" },
  { id: "annul", name: "Orb of Annulment", img: "/images/annul.png" },
];

/** Divine price of one of each unit, from the Currency feed (divine = 1). */
const unitPrices = computed(() => {
  const currency = entriesByType.value.get("Currency") ?? [];
  return UNITS.map((u) => ({
    ...u,
    divine: u.id === "divine" ? 1 : currency.find((e) => e.name === u.name)?.primaryValue,
  }));
});

/** Every unit except the one the row's main price is already shown in. */
function otherPrices(divine: number): Array<{ text: string; img: string }> {
  const shown = currencyImg(autoCurrency(divine).currency);
  return unitPrices.value
    .filter((u) => u.img !== shown && u.divine)
    .map((u) => ({ img: u.img, text: round(convert(divine, u.divine!)) }));
}

function pct(change: number): string {
  const sign = change > 0 ? "+" : "";
  return `${sign}${Math.abs(change) >= 100 ? Math.round(change) : change.toFixed(1)}%`;
}

function isFav(name: string): boolean {
  return props.config.favorites.includes(name);
}

function toggleFav(name: string): void {
  const favs = props.config.favorites;
  props.config.favorites = isFav(name) ? favs.filter((n) => n !== name) : [...favs, name];
}
</script>
