<template>
  <!-- Price first and never truncated (the primary information at a glance);
       name second, smaller and muted, free to truncate - it exists for the edge
       case of checking what OCR actually recognized, not to be read during
       normal play. Price-first also means every price starts at the same
       left-aligned X by construction, so no width computation is needed just to
       keep them lined up. -->
  <!-- Never wraps: a second line makes the row taller than the game's own
       row and overlaps the next one. A name that outgrows the estimated
       width (rowsWidth) is truncated instead. -->
  <div class="flex items-baseline gap-x-2">
    <!-- A "?" with no ninja price becomes a button: one click = one trade
         search (manual-trade.ts, rate-limited there). Only reachable while the
         overlay is focused, since the overlay is click-through otherwise. -->
    <button
      v-if="row.clickable"
      type="button"
      class="shrink-0 -mx-1.5 px-1.5 rounded text-lg font-semibold cursor-pointer border border-dashed border-gray-500 hover:border-blue-400 hover:bg-gray-700 active:bg-gray-600 disabled:cursor-wait"
      :class="priceClass"
      :disabled="row.loading"
      title="Trade search"
      @click.stop="emit('price-click')"
    >
      <span
        v-if="row.loading"
        class="inline-block w-4 h-4 align-middle rounded-full border-2 border-gray-500 border-t-blue-400 animate-spin"
      />
      <template v-else>{{ row.priceText }}</template>
    </button>
    <span v-else class="shrink-0 text-lg font-semibold" :class="priceClass">{{ row.priceText }}</span>
    <!-- Off by default (reward-names.ts): only needed to spot a misread. "short"
         and "full" share this markup; the widget's width is what differs. -->
    <span
      v-if="names !== 'hidden'"
      class="min-w-0 truncate text-sm text-gray-500"
      >{{ row.quantity }}x {{ row.displayName }}</span
    >
    <!-- Named inline, on the price's own line, so this costs no extra height -
         the thing that lets a panel with many choices stay legible. Sits beside
         the price because that is the number it argues with: a gilded trap
         means "this price is a lure". -->
    <span
      v-for="rune in highlights"
      :key="rune.index"
      class="shrink-0"
      :class="markerClass(rune)"
      :title="runeTitle(rune)"
      >{{ markerText(rune) }}</span
    >
  </div>
  <!-- Full rune list, second line - only in the detail modes. This is what
       makes rows two lines tall, which is why "summary" omits it entirely
       rather than trying to shrink it. Gilded runes are underlined in gold:
       those are the slots that propagate, and they are what the whole feature
       exists for. -->
  <div
    v-if="mode !== 'summary' && row.runes.length"
    class="flex items-baseline gap-1.5 text-xs leading-tight"
  >
    <span
      v-for="rune in listed"
      :key="rune.index"
      :class="runeClass(rune)"
      :title="runeTitle(rune)"
      >{{ runeLabel(rune) }}{{ RATING_MARK[rune.rating] }}</span
    >
  </div>
</template>

<script setup lang="ts">
// One rendered reward row. Deliberately knows nothing about positioning - the
// widget places it absolutely against the game's own rows, the settings preview
// stacks a few of them normally - so both get identical markup from one source.
import { computed } from "vue";
import {
  RATING_MARK,
  markerClass,
  markerText,
  runeClass,
  runeLabel,
  runeTitle,
  rowHighlights,
  runesToShow,
  type RuneDisplayMode,
  type ExpeditionRowData,
} from "./rune-display";
import type { RewardNames } from "./reward-names";

const props = defineProps<{
  row: ExpeditionRowData;
  mode: RuneDisplayMode;
  names: RewardNames;
  /** Already-resolved colour for the price, so this component stays free of
   * ranking logic - the widget computes it from the live panel, the preview
   * passes a fixed one. */
  priceClass: string;
}>();

const emit = defineEmits<{ (e: "price-click"): void }>();

const highlights = computed(() => rowHighlights(props.row.runes));
const listed = computed(() => runesToShow(props.row.runes, props.mode));
</script>
