<template>
  <img
    v-if="found.icon || feedIcon"
    v-bind="$attrs"
    :src="found.icon || feedIcon"
    :alt="found.name"
    class="object-contain"
    @mouseenter="show"
    @mouseleave="place = null"
  />
  <span
    v-else
    v-bind="$attrs"
    class="flex items-center justify-center rounded bg-gray-800 text-xs font-semibold text-gray-400"
    @mouseenter="show"
    @mouseleave="place = null"
    >{{ found.name.charAt(0) }}</span
  >
  <!-- In <body>: the lists the icons sit in would cut it off. -->
  <Teleport v-if="place" to="body">
    <div
      class="pointer-events-none fixed flex flex-col gap-1 rounded border border-gray-600 bg-gray-900 p-2 text-sm text-gray-200 shadow-lg"
      style="z-index: 1000; width: 20rem"
      :style="place"
    >
      <div class="font-semibold text-yellow-200">
        {{ found.name }}
        <span v-if="found.name !== name" class="text-xs text-gray-400">{{
          name
        }}</span>
      </div>
      <div>{{ effects[name] }}</div>
      <slot />
    </div>
  </Teleport>
</template>

<script lang="ts">
export default { inheritAttrs: false };
</script>

<script setup lang="ts">
import { computed, shallowRef, type StyleValue } from "vue";
import { itemByPriceName } from "@/web/market-prices/item-lookup";
import { effects } from "./data";

const props = defineProps<{
  name: string;
  /** Used when the app has no picture for this item. */
  feedIcon?: string;
}>();

const found = computed(() => itemByPriceName(props.name));
/** Where the tooltip goes; null: hidden. */
const place = shallowRef<StyleValue | null>(null);

/** Under the icon, or over it in the lower half of the screen. */
function show(e: MouseEvent) {
  const icon = (e.currentTarget as HTMLElement).getBoundingClientRect();
  place.value = {
    left: `min(${icon.left}px, 100vw - 21rem)`,
    ...(icon.top < window.innerHeight / 2
      ? { top: `${icon.bottom + 6}px` }
      : { bottom: `${window.innerHeight - icon.top + 6}px` }),
  };
}
</script>
