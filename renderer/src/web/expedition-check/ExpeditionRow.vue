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
    <!-- One tier chip per rune, in the order of the game's rune icons, so each
         chip sits opposite the icon it rates. Gold ring = gilded. -->
    <span v-if="row.runes.length" class="flex shrink-0 gap-0.5 text-sm font-semibold">
      <span v-for="rune in row.runes" :key="rune.index" :class="chipClass(rune)" :title="runeTitle(rune)">{{
        chipText(rune)
      }}</span>
    </span>
  </div>
</template>

<script setup lang="ts">
// One rendered reward row. Deliberately knows nothing about positioning - the
// widget places it absolutely against the game's own rows, the settings preview
// stacks a few of them normally - so both get identical markup from one source.
import { chipClass, chipText, runeTitle, type ExpeditionRowData } from "./rune-display";
import type { RewardNames } from "./reward-names";

defineProps<{
  row: ExpeditionRowData;
  names: RewardNames;
  /** Already-resolved colour for the price, so this component stays free of
   * ranking logic - the widget computes it from the live panel, the preview
   * passes a fixed one. */
  priceClass: string;
}>();

const emit = defineEmits<{ (e: "price-click"): void }>();
</script>
