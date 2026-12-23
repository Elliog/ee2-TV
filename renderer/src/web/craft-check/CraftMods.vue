<template>
  <div class="flex min-h-0 flex-col gap-1">
    <div class="flex items-center gap-1">
      <button
        v-for="tab in tabs"
        :key="tab.title"
        type="button"
        class="whitespace-nowrap rounded border px-1.5"
        :class="
          tab.all === showAll
            ? 'border-blue-400 bg-gray-700 font-semibold'
            : 'border-gray-700 text-gray-400 hover:bg-gray-800'
        "
        @click="emit('all', tab.all)"
      >
        {{ tab.title }}
      </button>
      <input
        v-model="search"
        class="ml-auto w-24 min-w-0 rounded bg-gray-800 px-1.5 text-sm"
        :placeholder="t(':filter')"
        @mousedown.stop
      />
    </div>
    <div v-if="adds" class="text-xs text-gray-500">{{ quality }}</div>
    <div class="overflow-y-auto" style="max-height: 38vh">
      <div v-for="side in sides" :key="side.label">
        <div
          class="sticky top-0 bg-gray-900 text-xs font-semibold"
          :class="side.text"
        >
          {{ t(side.label, { ...(side.id && room[side.id]) }) }}
        </div>
        <div class="mb-1 border-l-2 pl-1.5" :class="side.edge">
          <div v-for="row in side.rows" :key="row.key">
            <button
              type="button"
              class="flex w-full items-center gap-1.5 border-b border-gray-800 text-left hover:bg-gray-800"
              @click="toggle(row.key)"
            >
              <span class="min-w-0 flex-1 truncate" :title="row.label">{{
                row.label
              }}</span>
              <CurrencyIcon
                v-for="name in row.from.slice(0, MAX_ICONS)"
                :key="name"
                :name="name"
                :feed-icon="iconOf(name)"
                class="h-5 w-5 shrink-0"
              />
              <span v-if="showOdds" class="shrink-0 font-semibold">{{
                percent(row.p)
              }}</span>
            </button>
            <template v-if="open.has(row.key)">
              <div
                v-for="tier in row.tiers"
                :key="tier.mod.id"
                class="flex items-center gap-1.5 pl-3 text-gray-300"
                :class="{ 'opacity-50': tier.locked }"
              >
                <button
                  type="button"
                  :title="t(':target')"
                  :class="[
                    targets.includes(tier.mod)
                      ? 'text-yellow-400'
                      : 'text-gray-600 hover:text-gray-300',
                    { invisible: !tier.plannable },
                  ]"
                  @click="emit('target', tier.mod)"
                >
                  <i class="fas fa-star"></i>
                </button>
                <span class="w-6 shrink-0 text-xs text-gray-500">{{
                  tier.rank ? `T${tier.rank}` : ""
                }}</span>
                <span class="min-w-0 flex-1">{{
                  tier.mod.x.replace(/\n/g, " / ")
                }}</span>
                <CurrencyIcon
                  v-for="name in tier.from"
                  :key="name"
                  :name="name"
                  :feed-icon="iconOf(name)"
                  class="h-5 w-5 shrink-0"
                />
                <span class="shrink-0 text-xs text-gray-500"
                  >ilvl {{ tier.mod.l }}</span
                >
                <span v-if="showOdds" class="w-12 shrink-0 text-right">{{
                  percent(tier.p)
                }}</span>
              </div>
            </template>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { useI18nNs } from "@/web/i18n";
import CurrencyIcon from "./CurrencyIcon.vue";
import { allSources, type Outcome } from "./engine/actions";
import { evenOdds, families, poolOf, slots } from "./engine/engine";
import type { Dataset, Item, ModDef } from "./engine/types";
import { CORRUPTION, SIDES } from "./sides";

/** Per line; every source shows once the line is open. */
const MAX_ICONS = 4;

const props = defineProps<{
  ds: Dataset;
  item: Item;
  outcome: Outcome;
  targets: ModDef[];
  /** Every mod of the base, or only what the selected currency gives. */
  all: boolean;
  iconOf: (name: string) => string;
}>();
const emit = defineEmits<{
  (e: "target", mod: ModDef): void;
  (e: "all", all: boolean): void;
}>();
const { t } = useI18nNs("craft_check");

const search = shallowRef("");
const open = shallowRef<ReadonlySet<string>>(new Set());
function toggle(key: string) {
  const next = new Set(open.value);
  if (!next.delete(key)) next.add(key);
  open.value = next;
}

/** What the selected currency gives: mods with their odds, or without. */
const byCurrency = computed(() => {
  const { adds, sure, options } = props.outcome;
  if (adds.length) return { title: t(":results"), adds };
  if (sure.length) return { title: t(":sure"), defs: sure };
  if (options.length) return { title: t(":options"), defs: options };
  return null;
});
const showAll = computed(() => props.all || !byCurrency.value);
const tabs = computed(() => [
  { all: true, title: t(":all_mods") },
  ...(byCurrency.value ? [{ all: false, title: byCurrency.value.title }] : []),
]);
const adds = computed(() =>
  showAll.value ? undefined : byCurrency.value?.adds,
);
const showOdds = computed(
  () => !!adds.value && !evenOdds(props.ds, props.item),
);

const sources = computed(() => allSources(props.ds, props.item));
const rows = computed(() => {
  const defs = showAll.value
    ? [...sources.value.keys()]
    : byCurrency.value?.defs;
  const wanted = search.value.trim().toLowerCase();
  return families(props.ds, props.item, defs, adds.value)
    .map((f) => {
      const known = f.tiers.map((tier) => {
        const { orbs, from, plannable } = sources.value.get(tier.mod)!;
        return {
          ...tier,
          orbs,
          from: showAll.value ? from : [],
          plannable: plannable && !tier.locked,
        };
      });
      const byOrbs = known.filter((tier) => tier.orbs);
      const tiers = known
        .filter((tier) => !adds.value || tier.p > 0)
        // T1 is the best an orb can roll; only the whole pool tells it.
        .map((tier) => ({
          ...tier,
          rank:
            byCurrency.value?.defs && !showAll.value
              ? 0
              : byOrbs.indexOf(tier) + 1,
        }));
      return {
        ...f,
        tiers,
        from: [...new Set(tiers.flatMap((tier) => tier.from))],
        orbs: byOrbs.length > 0,
      };
    })
    .filter((f) => f.tiers.length && f.label.toLowerCase().includes(wanted))
    .sort((a, b) => Number(b.orbs) - Number(a.orbs));
});

const sides = computed(() =>
  [...SIDES, CORRUPTION]
    .map((side) => ({
      ...side,
      rows: rows.value.filter((row) => row.affix === side.id),
    }))
    .filter((side) => side.rows.length),
);
const room = computed(() => slots(props.item));

const quality = computed(() => {
  if (!showOdds.value) return t(":odds_unknown");
  const { wq } = poolOf(props.ds, props.item);
  const total = wq[0] + wq[1] + wq[2];
  const [own, borrowed, unknown] = wq.map((n) => Math.round((100 * n) / total));
  return t(":odds_quality", { own, borrowed, unknown });
});

const percent = (p: number) => `${(100 * p).toFixed(p < 0.01 ? 2 : 1)}%`;
</script>
