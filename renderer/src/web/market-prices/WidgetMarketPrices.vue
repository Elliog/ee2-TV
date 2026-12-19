<template>
  <Widget :config="config" move-handles="corners" :inline-edit="false">
    <div class="widget-default-style flex flex-col gap-1.5 p-2 text-gray-100" style="width: 26rem">
      <!-- Header. Default: what one divine buys. While a price is hovered: that
           item's REAL market price in each currency it trades against
           (poe.ninja pairs), not a conversion through the divine rate. -->
      <div class="flex h-6 items-center gap-2 text-sm">
        <template v-if="hovered">
          <span class="flex min-w-0 items-center gap-1">
            1
            <img v-if="iconFor(hovered.baseName)" :src="iconFor(hovered.baseName)" class="h-5 w-5 object-contain" />
            <span v-else class="truncate text-gray-400">{{ hovered.name }}</span>
            =
          </span>
          <span
            v-if="hoverDetail.kind === 'loading'"
            class="inline-block h-4 w-4 animate-spin rounded-full border-2 border-gray-600 border-t-blue-400"
          />
          <template v-else-if="hoverDetail.kind === 'pairs'">
            <span
              v-for="p in hoverDetail.pairs"
              :key="p.currency"
              class="flex items-center gap-0.5 font-semibold"
              :title="`24h volume: ${round(p.volume)} div`"
            >
              {{ round(p.rate) }}<img :src="currencyImg(p.currency)" class="h-5 w-5" />
            </span>
          </template>
          <span v-else class="text-xs text-gray-500">{{ t(":no_pairs") }}</span>
        </template>
        <template v-else>
          <span class="flex items-center gap-1">1 <img src="/images/divine.png" class="h-5 w-5" /> =</span>
          <span v-for="r in rates" :key="r.img" class="flex items-center gap-0.5 font-semibold">
            {{ r.text }}<img :src="r.img" class="h-5 w-5" />
          </span>
        </template>
        <span class="ml-auto text-xs text-gray-500">{{ loading ? t(":loading") : "" }}</span>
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
          <span v-if="c.id === ALL" class="text-xs font-semibold">ALL</span>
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
        <div
          v-for="row in rows"
          :key="row.name"
          class="flex items-center gap-2 border-b border-gray-800 py-0.5"
        >
          <img
            v-if="iconFor(row.baseName)"
            :src="iconFor(row.baseName)"
            class="h-7 w-7 shrink-0 object-contain"
          />
          <span
            v-else
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-gray-800 text-xs font-semibold text-gray-400"
            >{{ row.baseName.charAt(0) }}</span
          >
          <span class="min-w-0 flex-1 truncate text-sm" :title="row.name">{{ row.name }}</span>
          <span
            class="flex shrink-0 cursor-default items-center gap-0.5 rounded px-0.5 font-semibold text-gray-100 hover:bg-gray-700"
            @mouseenter="onPriceEnter(row)"
            @mouseleave="onPriceLeave(row)"
          >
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
            :class="(row.sparkline?.totalChange ?? 0) >= 0 ? 'text-green-400' : 'text-red-400'"
            >{{ row.sparkline ? pct(row.sparkline.totalChange) : "" }}</span
          >
          <button
            type="button"
            class="shrink-0 px-0.5"
            :class="isFav(row.name) ? 'text-yellow-400' : 'text-gray-600 hover:text-gray-300'"
            @click="toggleFav(row.name)"
          >
            <i class="fa-star" :class="isFav(row.name) ? 'fas' : 'far'"></i>
          </button>
        </div>
        <div v-if="!rows.length" class="py-2 text-sm text-gray-500">
          {{ loading ? t(":loading") : config.category === FAV ? t(":fav_empty") : t(":empty") }}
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
import { MainProcess } from "@/web/background/IPC";
import { displayRounding, usePoeninja, type FlatPriceEntry } from "@/web/background/Prices";
import { ITEM_BY_REF } from "@/assets/data";
import { useLeagues } from "@/web/background/Leagues";
import { cachedDetail, detailKey, requestDetail, type PairPrice } from "./market-detail";
import type { MarketRow } from "./market";
import {
  ALL,
  CATEGORY_LABELS,
  FAV,
  categoryIconItem,
  categoryOptions,
  iconLookupName,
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
  props.config.wmTitle = "";
  props.config.wmFlags = ["invisible-on-blur"];
  props.config.category = "Currency";
  props.config.search = "";
  wm.show(props.config.wmId);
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
  if (hoverTimer !== null) clearTimeout(hoverTimer);
  hotkeyController.abort();
});

const loading = computed(() => initialLoading());

const iconCache = new Map<string, string>();
function iconFor(name: string): string {
  let icon = iconCache.get(name);
  if (icon === undefined) {
    const ref = iconLookupName(name);
    const found =
      ITEM_BY_REF("ITEM", ref)?.[0] ?? ITEM_BY_REF("UNIQUE", ref)?.[0] ?? ITEM_BY_REF("GEM", ref)?.[0];
    icon = found?.icon && found.icon !== "%NOT_FOUND%" ? found.icon : "";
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
    const withIcon = (entriesByType.value.get(c.id) ?? []).filter((e) => iconFor(e.name));
    const name = categoryIconItem(c.id, withIcon);
    return { ...c, icon: name ? iconFor(name) : "" };
  });
  return [opts[0], { id: FAV, label: t(":favorites"), icon: "" }, ...opts.slice(1)];
});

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
  return { text: displayRounding(v.min, false, true), img: currencyImg(v.currency) };
}

function round(n: number): string {
  return displayRounding(n, false, true);
}

// --- Hover: real market prices ------------------------------------------
// Only exchange categories (rows with a 24h volume) have per-currency pairs.
// The request waits HOVER_DELAY_MS so sweeping the mouse down the list does
// not fire one request per row; results are cached in market-detail.ts.
const HOVER_DELAY_MS = 300;
const leagues = useLeagues();
const hovered = shallowRef<MarketRow | null>(null);
const detailTick = shallowRef(0);
let hoverTimer: ReturnType<typeof setTimeout> | null = null;

function onPriceEnter(row: MarketRow): void {
  hovered.value = row;
  if (hoverTimer !== null) clearTimeout(hoverTimer);
  const league = leagues.selectedId.value;
  if (!league || !row.type || row.volume === undefined) return;
  const type = row.type;
  hoverTimer = setTimeout(() => {
    hoverTimer = null;
    if (hovered.value !== row) return;
    requestDetail(league, type, row.detailsId, () => detailTick.value++);
  }, HOVER_DELAY_MS);
}

function onPriceLeave(row: MarketRow): void {
  if (hovered.value === row) hovered.value = null;
  if (hoverTimer !== null) {
    clearTimeout(hoverTimer);
    hoverTimer = null;
  }
}

const hoverDetail = computed<{ kind: "loading" } | { kind: "pairs"; pairs: PairPrice[] } | { kind: "none" }>(() => {
  if (detailTick.value < 0) return { kind: "none" };
  const row = hovered.value;
  const league = leagues.selectedId.value;
  if (!row || !league || !row.type || row.volume === undefined) return { kind: "none" };
  const state = cachedDetail(detailKey(league, row.type, row.detailsId));
  if (!state || state.kind === "loading") return { kind: "loading" };
  if (state.kind === "error" || !state.pairs.length) return { kind: "none" };
  return { kind: "pairs", pairs: state.pairs };
});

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
