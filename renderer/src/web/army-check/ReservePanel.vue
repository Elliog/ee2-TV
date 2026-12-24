<template>
  <div class="grid grid-cols-6 gap-1">
    <button
      v-for="(tile, i) in unknownTiles"
      :key="'u' + i"
      type="button"
      class="rounded border border-yellow-600"
      :title="t(':pick')"
      @click="emit('name-tile', i)"
    >
      <TroopPortrait :troop="null">
        <span :class="COUNT_CLASS" class="text-yellow-400">{{
          tile.count
        }}</span>
      </TroopPortrait>
    </button>
    <div
      v-for="r in troops"
      :key="r.troop.id"
      class="rounded border border-gray-700"
    >
      <TroopPortrait :troop="r.troop" :src="images[r.troop.portrait]">
        <button
          v-if="rankUp(r.troop)"
          type="button"
          :class="[CORNER_CLASS, RANK_CLASS[r.troop.rank] ?? 'text-gray-400']"
          class="left-0 rounded-br"
          :title="t(':rank_up')"
          @click="emit('rank-up', r.troop)"
        >
          {{ rankMark(r.troop) }}
        </button>
        <input
          type="number"
          min="0"
          :class="COUNT_CLASS"
          class="w-11"
          :value="r.count"
          @mousedown.stop
          @change="
            emit(
              'recount',
              r.troop.id,
              ($event.target as HTMLInputElement).valueAsNumber,
            )
          "
        />
      </TroopPortrait>
    </div>
    <button
      type="button"
      class="flex aspect-[7/6] items-center justify-center rounded border border-dashed border-gray-600 text-gray-400 hover:text-gray-100"
      :title="t(':reserve_add')"
      @click="emit('add')"
    >
      <i class="fas fa-plus"></i>
    </button>
  </div>
  <div class="flex items-center gap-2 text-xs text-gray-400">
    <span>{{ t(":reserve_scroll") }}</span>
    <button
      type="button"
      class="shrink-0 rounded bg-gray-700 px-2 text-gray-200 hover:bg-gray-600"
      @click="emit('clear')"
    >
      {{ t(":reserve_clear") }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18nNs } from "@/web/i18n";
import { COUNT_CLASS, CORNER_CLASS, RANK_CLASS, rankMark } from "./cell-style";
import type { Troop } from "./data";
import TroopPortrait from "./TroopPortrait.vue";

/** Saved reserve, editable; tiles the last read could not name first. */
defineProps<{
  troops: Array<{ troop: Troop; count: number }>;
  unknownTiles: Array<{ count: number }>;
  images: Record<string, string>;
  rankUp: (troop: Troop) => Troop | null;
}>();
const emit = defineEmits<{
  (e: "name-tile", index: number): void;
  (e: "rank-up", troop: Troop): void;
  (e: "recount", troopId: string, count: number): void;
  (e: "add" | "clear"): void;
}>();
const { t } = useI18nNs("army_check");
</script>
