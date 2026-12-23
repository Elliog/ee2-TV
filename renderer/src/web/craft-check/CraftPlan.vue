<template>
  <div class="flex flex-col gap-1 border-t border-gray-700 pt-1">
    <div class="flex items-center gap-2">
      <span class="whitespace-nowrap font-semibold">{{ t(":plan") }}</span>
      <label
        class="ml-auto flex items-center gap-1 whitespace-nowrap text-xs text-gray-400"
      >
        {{ t(":base_price") }}
        <input
          v-model.number="basePrice"
          type="number"
          min="0"
          class="w-14 rounded bg-gray-800 px-1"
          @mousedown.stop
        />
      </label>
      <button
        type="button"
        class="rounded bg-gray-700 px-2 hover:bg-gray-600 disabled:opacity-40"
        :disabled="!targets.length || computing"
        @click="start"
      >
        {{ computing ? t(":computing") : t(":compute") }}
      </button>
    </div>
    <div v-if="!targets.length" class="text-xs text-gray-500">
      {{ t(":plan_hint", { n: MAX_TARGETS }) }}
    </div>
    <button
      v-for="mod in targets"
      :key="mod.id"
      type="button"
      class="flex items-baseline gap-1.5 border-l-2 pl-1.5 text-left text-indigo-300 hover:line-through"
      :class="SIDES.find((side) => side.id === mod.t)?.edge"
      @click="emit('target', mod)"
    >
      <i class="fas fa-star text-xs text-yellow-400"></i>
      {{ mod.x.replace(/\n/g, " / ") }}
    </button>

    <div v-if="error" class="text-red-400">{{ error }}</div>
    <div v-if="plan && !routes.length" class="text-gray-400">
      {{ t(plan.base ? ":plan_none" : ":plan_slots") }}
    </div>
    <div v-for="r in routes" :key="r.label">
      <div class="flex items-center gap-1">
        <span>{{ r.label }}</span>
        <span class="ml-auto font-semibold">{{
          money(r.route.cost).text
        }}</span>
        <img :src="money(r.route.cost).icon" class="h-4 w-4" />
      </div>
      <div
        v-for="name in r.route.runes"
        :key="name"
        class="flex items-center gap-1 pl-2 text-gray-300"
      >
        <CurrencyIcon
          :name="name"
          :feed-icon="iconOf(name)"
          class="h-5 w-5 shrink-0"
        />
        <span class="min-w-0 truncate">{{ itemByPriceName(name).name }}</span>
      </div>
      <div
        v-for="(stage, i) in r.route.stages"
        :key="i"
        class="flex items-center gap-1 pl-2 text-gray-300"
      >
        <template v-if="stage.use">
          <CurrencyIcon
            v-for="name in [stage.use.name, ...stage.use.omens]"
            :key="name"
            :name="name"
            :feed-icon="iconOf(name)"
            class="h-5 w-5 shrink-0"
          />
          <span v-if="stage.use.times > 1">{{ stage.use.times }}×</span>
          <span class="min-w-0 truncate">{{
            itemByPriceName(stage.use.name).name
          }}</span>
          <span class="ml-auto shrink-0 text-xs text-gray-400"
            >{{ (100 * stage.hit).toFixed(1) }}%</span
          >
        </template>
        <span v-else>{{ t(":new_base") }}</span>
      </div>
    </div>
    <div v-if="routes.length" class="text-xs text-gray-500">
      {{ t(":plan_average") }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { useI18nNs } from "@/web/i18n";
import { itemByPriceName } from "@/web/market-prices/item-lookup";
import CurrencyIcon from "./CurrencyIcon.vue";
import { ECHOES, type Action } from "./engine/actions";
import { MAX_TARGETS } from "./engine/route";
import type { Dataset, Item, ModDef } from "./engine/types";
import { usePlanner } from "./planner";
import type { useCurrencyPrices } from "./prices";
import { SIDES } from "./sides";

const props = defineProps<{
  ds: Dataset;
  item: Item;
  actions: Action[];
  targets: ModDef[];
  prices: ReturnType<typeof useCurrencyPrices>;
}>();
const emit = defineEmits<{ (e: "target", mod: ModDef): void }>();
const { t } = useI18nNs("craft_check");
const { money, iconOf, priceOf } = props.prices;

const basePrice = shallowRef(1);
const { plan, computing, error, compute, clear } = usePlanner();
watch(() => [props.item, props.targets, basePrice.value], clear);

const names = [
  ...new Set(props.actions.flatMap((action) => [action.name, ...action.omens])),
  ECHOES,
];
function start() {
  compute({
    ds: props.ds,
    item: props.item,
    targets: props.targets,
    prices: Object.fromEntries(names.map((name) => [name, priceOf(name)])),
    base: basePrice.value || 0,
  });
}

const routes = computed(() => {
  const { keep, fresh, luck, base } = plan.value ?? {};
  return [
    { label: t(":plan_keep"), route: keep },
    {
      label: t(":plan_luck", { p: Math.round(100 * (luck?.p ?? 0)) }),
      route: luck?.route,
    },
    { label: t(":plan_fresh", { base }), route: fresh },
  ].flatMap(({ label, route }) => (route ? [{ label, route }] : []));
});
</script>
