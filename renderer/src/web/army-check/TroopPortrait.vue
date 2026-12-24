<template>
  <div
    class="relative aspect-[7/6] w-full overflow-hidden rounded-sm bg-gray-900"
    :title="troop?.name"
  >
    <img
      v-if="src"
      :src="src"
      class="h-full w-full object-cover"
      draggable="false"
    />
    <span
      v-else
      class="line-clamp-3 px-0.5 text-xs leading-tight text-gray-300"
      :class="$slots.default ? 'mt-4 text-center' : 'mt-0.5'"
      >{{ troop?.name ?? "?" }}</span
    >
    <slot />
  </div>
</template>

<script setup lang="ts">
import type { Troop } from "./data";

defineProps<{ troop: Troop | null; src?: string }>();
</script>
