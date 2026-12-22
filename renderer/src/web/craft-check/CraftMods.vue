<template>
  <div class="flex min-h-0 flex-col gap-1">
    <div class="flex items-center gap-2">
      <span class="font-semibold">{{ view.title }}</span>
      <input
        v-model="search"
        class="ml-auto w-32 rounded bg-gray-800 px-1.5 text-sm"
        :placeholder="t(':filter')"
        @mousedown.stop
      />
    </div>
    <div v-if="view.adds" class="text-xs text-gray-500">{{ quality }}</div>
    <div class="overflow-y-auto" style="max-height: 38vh">
      <div v-for="side in sides" :key="side.id">
        <div
          class="sticky top-0 bg-gray-900 text-xs font-semibold"
          :class="side.text"
        >
          {{
            t(side.label, { used: room[side.id].used, max: room[side.id].max })
          }}
        </div>
        <div class="mb-1 border-l-2 pl-1.5" :class="side.edge">
          <div v-for="row in side.rows" :key="row.key">
            <button
              type="button"
              class="flex w-full items-baseline gap-1.5 border-b border-gray-800 text-left hover:bg-gray-800"
              @click="toggle(row.key)"
            >
              <span class="min-w-0 flex-1 truncate" :title="row.label">{{
                row.label
              }}</span>
              <span v-if="showOdds" class="shrink-0 font-semibold">{{
                percent(row.p)
              }}</span>
            </button>
            <template v-if="open.has(row.key)">
              <div
                v-for="tier in row.tiers"
                :key="tier.mod.id"
                class="flex items-baseline gap-1.5 pl-3 text-gray-300"
              >
                <button
                  type="button"
                  :title="t(':target')"
                  :class="
                    targets.includes(tier.mod)
                      ? 'text-yellow-400'
                      : 'text-gray-600 hover:text-gray-300'
                  "
                  @click="emit('target', tier.mod)"
                >
                  <i class="fas fa-star"></i>
                </button>
                <span class="w-6 shrink-0 text-xs text-gray-500">{{
                  tier.tier ? `T${tier.tier}` : ""
                }}</span>
                <span class="min-w-0 flex-1">{{
                  tier.mod.x.replace(/\n/g, " / ")
                }}</span>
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
import type { Outcome } from "./engine/actions";
import { evenOdds, families, poolOf, slots } from "./engine/engine";
import type { Dataset, Item, ModDef } from "./engine/types";
import { SIDES } from "./sides";

const props = defineProps<{
  ds: Dataset;
  item: Item;
  outcome: Outcome;
  targets: ModDef[];
}>();
const emit = defineEmits<{ (e: "target", mod: ModDef): void }>();
const { t } = useI18nNs("craft_check");

const search = shallowRef("");
const open = shallowRef<ReadonlySet<string>>(new Set());
function toggle(key: string) {
  const next = new Set(open.value);
  if (!next.delete(key)) next.add(key);
  open.value = next;
}

/** What to list: the odds, results without odds, or just the pool of the item. */
const view = computed(() => {
  const { adds, sure, options } = props.outcome;
  if (adds.length) return { title: t(":results"), adds };
  if (sure.length) return { title: t(":sure"), defs: sure };
  if (options.length) return { title: t(":options"), defs: options };
  return { title: t(":pool") };
});
const showOdds = computed(
  () => !!view.value.adds && !evenOdds(props.ds, props.item),
);

const rows = computed(() => {
  const { adds, defs } = view.value;
  const wanted = search.value.trim().toLowerCase();
  return families(props.ds, props.item, defs, adds)
    .map((f) => ({
      ...f,
      tiers: f.tiers
        .filter((tier) => !adds || tier.p > 0)
        // Only the whole pool tells the tier numbers.
        .map((tier) => ({ ...tier, tier: defs ? 0 : tier.tier })),
    }))
    .filter((f) => f.tiers.length && f.label.toLowerCase().includes(wanted));
});

const sides = computed(() =>
  SIDES.map((side) => ({
    ...side,
    rows: rows.value.filter((row) => row.affix === side.id),
  })).filter((side) => side.rows.length),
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
