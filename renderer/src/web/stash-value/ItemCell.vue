<template>
  <div class="h-6 w-6 shrink-0">
    <img v-if="icon" :src="icon" class="max-h-full max-w-full" />
  </div>
  <span
    class="flex-1 truncate"
    :class="{ 'italic text-gray-400': !name, 'line-through': struck }"
    >{{ name ?? t(":unknown_slot", [slotKey]) }}</span
  >
</template>

<script setup lang="ts">
import { useI18nNs } from "@/web/i18n";

/** Icon and name of the item in a slot, at the start of a row. */
defineProps<{
  slotKey: string;
  name: string | null;
  icon: string | null;
  struck?: boolean;
}>();
const { t } = useI18nNs("stash_value");
</script>
