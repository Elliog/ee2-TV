<template>
  <div v-for="text in given" :key="text" class="text-blue-300">
    {{ text }}
  </div>
  <div v-if="limits.length" class="text-xs text-gray-400">
    {{ limits.join(" · ") }}
  </div>
  <div
    v-if="blocked && blocked.key !== 'pick_mod'"
    class="text-xs text-yellow-500"
  >
    {{ t(`:blocked.${blocked.key}`, blocked.params ?? {}) }}
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import type { Action } from "./engine/actions";
import { poolOf } from "./engine/engine";
import type { Dataset, Item } from "./engine/types";

const props = defineProps<{ ds: Dataset; item: Item; action: Action }>();
const { t } = useI18nNs("craft_check");

/** What an essence, alloy or emotion gives on this base: its own text doesn't say. */
const given = computed(() => {
  const texts = poolOf(props.ds, props.item)
    .guaranteed.filter(([currency]) => currency === props.action.name)
    .map(([, mod]) => props.ds.mods[mod].x.replace(/\n/g, " / "));
  // The same mod can exist as a prefix and as a suffix.
  return new Set(texts);
});
const limits = computed(() => {
  const { min, minItemLevel, maxItemLevel } = props.action;
  return [
    min && t(":min_mod_level", { n: min }),
    minItemLevel && t(":blocked.ilvl_min", { n: minItemLevel }),
    maxItemLevel && t(":blocked.ilvl_max", { n: maxItemLevel }),
  ].filter(Boolean);
});
const blocked = computed(() => props.action.run(props.item).blocked);
</script>
