<template>
  <div class="flex flex-wrap gap-0.5">
    <span
      v-for="(c, i) in chips"
      :key="i"
      class="inline-flex h-4 w-4 items-center justify-center rounded-sm text-[0.6rem]"
      :class="[c.color, TONE[c.tone]]"
      :title="t(`:${c.key}`, { v: c.value ?? '' })"
    >
      <i class="fas" :class="c.icon"></i>
    </span>
  </div>
</template>

<script setup lang="ts">
import { useI18nNs } from "@/web/i18n";
import type { Chip } from "./traits";

defineProps<{ chips: Chip[] }>();
const { t } = useI18nNs("army_check");
const TONE: Record<Chip["tone"], string> = {
  good: "bg-green-900 ring-1 ring-green-500",
  bad: "bg-red-900 ring-1 ring-red-500",
  plain: "bg-gray-900",
};
</script>
