<template>
  <div class="flex flex-col gap-1 border-t border-gray-700 pt-1">
    <div class="flex flex-wrap gap-x-2 text-xs text-gray-300">
      <span
        >{{ t(":target") }}
        <b class="text-gray-100">{{ suggestion.targetPower }}</b></span
      >
      <span
        :class="
          suggestion.power < suggestion.targetPower
            ? 'text-red-400'
            : 'text-green-400'
        "
        >{{ t(":army_power") }}
        <b>{{ Math.round(suggestion.power) }}</b><template
          v-if="suggestion.power < suggestion.targetPower"
        >
          ({{ t(":short") }})</template
        ></span
      >
      <span
        v-if="suggestion.wins < suggestion.scenarios"
        class="text-red-400"
        :title="t(':may_lose_hint')"
        >{{ t(":may_lose") }}</span
      >
      <span class="text-gray-300" :title="t(':losses_hint')">{{
        t(":losses", lossPercents)
      }}</span>
      <span v-if="suggestion.unknownShare > 0" class="text-yellow-400">{{
        t(":unknown_share", {
          p: Math.round(suggestion.unknownShare * 100),
        })
      }}</span>
    </div>
    <div v-for="part in suggestionRows" :key="part.key" :class="GRID_CLASS">
      <span class="self-center text-xs text-gray-500" :title="t(part.key)">{{
        part.mark
      }}</span>
      <template v-for="(p, col) in part.cells" :key="col">
        <div v-if="p === 'siege'" :class="SLOT_CLASS" :title="t(':siege_slot')">
          {{ t(":siege") }}
        </div>
        <div v-else-if="p" class="flex flex-col gap-0.5">
          <TroopPortrait
            :troop="p.troop"
            :src="images[p.troop.portrait]"
            class="border border-gray-600"
            :title="
              [p.troop.name, p.troop.description, reasonText(p.reasons)]
                .filter(Boolean)
                .join('\n')
            "
          >
            <span
              v-if="p.troop.rank !== 'Regular'"
              :class="[CORNER_CLASS, RANK_CLASS[p.troop.rank]]"
              class="left-0 rounded-br"
              >{{ rankMark(p.troop) }}</span
            >
            <span
              :class="CORNER_CLASS"
              class="right-0 rounded-bl text-gray-300"
              >{{ armyPower(p.troop) }}</span
            >
            <span
              v-if="p.edge"
              class="absolute bottom-0 left-0 rounded-tr bg-black/70 px-1 text-xs"
              :class="p.edge > 0 ? 'text-green-400' : 'text-red-400'"
              :title="t(p.edge > 0 ? ':edge_up' : ':edge_down')"
              ><i
                class="fas"
                :class="
                  'fa-angle' +
                  (Math.abs(p.edge) > 1 ? 's' : '') +
                  (p.edge > 0 ? '-up' : '-down')
                "
              ></i
            ></span>
            <span
              v-if="p.lost"
              class="absolute bottom-0 right-0 rounded-tl bg-black/70 px-1 text-xs"
              :class="p.lost >= p.count ? 'text-red-400' : 'text-yellow-300'"
              :title="t(':lost')"
              ><i class="fas fa-heart-crack"></i
            ></span>
            <span :class="COUNT_CLASS" class="px-1.5">{{ p.count }}</span>
          </TroopPortrait>
          <TraitIcons :chips="reasonChips(p.reasons)" />
        </div>
        <div v-else :class="SLOT_CLASS"></div>
      </template>
    </div>
    <div v-if="!hasReserve" class="text-xs text-yellow-400">
      {{ t(":no_reserve") }}
    </div>
    <div class="text-xs text-gray-500">{{ t(":heuristic") }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import {
  CORNER_CLASS,
  COUNT_CLASS,
  GRID_CLASS,
  RANK_CLASS,
  SLOT_CLASS,
  rankMark,
  useReasonText,
} from "./cell-style";
import { armyPower } from "./data";
import { lossRange, type Pick as ArmyPick, type Suggestion } from "./recommend";
import { reasonChips } from "./traits";
import TraitIcons from "./TraitIcons.vue";
import TroopPortrait from "./TroopPortrait.vue";

/** Each cell faces the enemy column right above it. */
const props = defineProps<{
  suggestion: Suggestion;
  images: Record<string, string>;
  hasReserve: boolean;
}>();
const { t } = useI18nNs("army_check");
const reasonText = useReasonText();

/** losses to expect, in steps of 5%: they are not known any closer */
const lossPercents = computed(() => {
  const s = props.suggestion;
  const [low, high] = lossRange(s.power ? s.lostPower / s.power : 0).map(
    (x) => Math.round(x * 20) * 5,
  );
  return { low, high };
});

/** a row's 4 cells in the player's grid order: the pick, the siege weapon's, or none */
function cellsOf(picks: ArmyPick[], siegeColumn: number | null = null) {
  return [0, 1, 2, 3].map(
    (c) =>
      picks.find((p) => p.column === c) ??
      (c === siegeColumn ? ("siege" as const) : null),
  );
}

const suggestionRows = computed(() => [
  { key: ":front", mark: "I", cells: cellsOf(props.suggestion.front) },
  {
    key: ":back",
    mark: "II",
    cells: cellsOf(props.suggestion.back, props.suggestion.siegeColumn),
  },
]);
</script>
