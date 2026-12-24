<template>
  <div v-for="row in ROWS" :key="row" :class="GRID_CLASS">
    <span
      class="self-center text-xs text-gray-400"
      :title="t(row === 'back' ? ':back' : ':front')"
      >{{ row === "back" ? "II" : "I" }}</span
    >
    <div
      v-for="cell in cells.filter((c) => c.row === row)"
      :key="cell.key"
      class="flex flex-col gap-0.5"
    >
      <TroopPortrait
        :troop="cell.troop"
        :src="cell.troop ? images[cell.troop.portrait] : undefined"
        class="border"
        :class="cell.count ? 'border-gray-500' : 'border-gray-800 opacity-60'"
      >
        <button
          v-if="rankUp(cell.troop)"
          type="button"
          :class="[
            CORNER_CLASS,
            RANK_CLASS[cell.troop!.rank] ?? 'text-gray-400',
          ]"
          class="left-0 rounded-br"
          :title="t(':rank_up')"
          @click="emit('set-troop', cell.key, rankUp(cell.troop)!.id)"
        >
          {{ rankMark(cell.troop!) }}
        </button>
        <button
          type="button"
          :class="CORNER_CLASS"
          class="right-0 rounded-bl"
          :title="t(':pick')"
          @click="emit('pick', cell.key)"
        >
          <i class="fas fa-pen"></i>
        </button>
        <input
          type="number"
          min="0"
          placeholder="-"
          :class="[COUNT_CLASS, cell.votes > 1 ? '' : 'text-yellow-400']"
          class="w-12"
          :title="cell.votes > 1 ? '' : t(':count_unsure')"
          :value="cell.count || ''"
          @mousedown.stop
          @change="
            emit(
              'recount',
              cell.key,
              ($event.target as HTMLInputElement).valueAsNumber,
            )
          "
        />
      </TroopPortrait>
      <TraitIcons v-if="cell.troop" :chips="troopChips(cell.troop)" />
      <div
        v-if="cell.troop && countersOf(cell.troop).length"
        class="grid grid-cols-3 gap-0.5"
        :title="t(':counters')"
      >
        <TroopPortrait
          v-for="c in countersOf(cell.troop)"
          :key="c.troop.id"
          :troop="c.troop"
          :src="images[c.troop.portrait]"
          class="border border-green-700"
          :title="`${c.troop.name}: ${reasonText(c.reasons)}`"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import {
  COUNT_CLASS,
  CORNER_CLASS,
  GRID_CLASS,
  RANK_CLASS,
  rankMark,
  useReasonText,
} from "./cell-style";
import { recruitable, type ConquerorsData, type Troop } from "./data";
import { ROWS, type GridCell } from "./enemy-cells";
import { bestCounters } from "./matchup";
import { troopChips } from "./traits";
import TraitIcons from "./TraitIcons.vue";
import TroopPortrait from "./TroopPortrait.vue";

/** Row II (back) above row I (front), as in game. Every cell can be edited. */
const props = defineProps<{
  cells: GridCell[];
  data: ConquerorsData | null;
  images: Record<string, string>;
  rankUp: (troop: Troop | null) => Troop | null;
}>();
const emit = defineEmits<{
  (e: "set-troop", key: string, troopId: string): void;
  (e: "pick", key: string): void;
  (e: "recount", key: string, count: number): void;
}>();
const { t } = useI18nNs("army_check");
const reasonText = useReasonText();

/** best counters of each enemy troop among the recruitable ones, whatever the reserve */
const counters = computed(() => {
  const d = props.data;
  const cache = new Map<string, ReturnType<typeof bestCounters>>();
  return (enemy: Troop) => {
    if (!d) return [];
    let found = cache.get(enemy.id);
    if (!found) {
      found = bestCounters(enemy, recruitable(d.troops), d.advantages);
      cache.set(enemy.id, found);
    }
    return found;
  };
});
const countersOf = (enemy: Troop) => counters.value(enemy);
</script>
