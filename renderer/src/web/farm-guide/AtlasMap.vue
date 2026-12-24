<template>
  <div class="flex flex-col gap-2">
    <div v-for="view in views" :key="view.tree">
      <div class="text-gray-400">
        {{
          view.tree === "Atlas" ? t(":atlas") : `${t(":atlas")} ${view.tree}`
        }}
      </div>
      <div
        class="relative"
        :style="{ width: `${view.width}px`, height: `${view.height}px` }"
      >
        <svg
          class="absolute inset-0 h-full w-full text-gray-600"
          :viewBox="view.viewBox"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
        >
          <path :d="view.paths.links" stroke-width="10" />
          <path :d="view.paths.dots" stroke-width="50" />
          <path :d="view.paths.notables" stroke-width="90" />
        </svg>
        <button
          v-for="point in view.points"
          :key="point.name"
          type="button"
          class="absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 hover:ring-gray-100"
          :class="point.name === opened ? 'ring-gray-100' : 'ring-gray-400'"
          :style="{ left: `${point.left}px`, top: `${point.top}px` }"
          :title="titleOf(point)"
          @click="opened = point.name === opened ? null : point.name"
        >
          <img :src="passiveIcon(point.name)" class="rounded-full" />
          <span
            class="absolute -bottom-1 -right-2 rounded px-1 font-semibold leading-tight text-gray-900"
            :class="
              point.option === point.guide ? 'bg-gray-200' : 'bg-orange-400'
            "
            >{{ point.option ?? "?" }}</span
          >
        </button>
      </div>
      <!-- the options of the passive clicked, under its map -->
      <div
        v-for="point in view.points.filter((p) => p.name === opened)"
        :key="point.name"
        class="mt-1"
      >
        <div class="text-gray-100">{{ point.name }}</div>
        <button
          v-for="(text, i) in point.options"
          :key="i"
          type="button"
          class="flex w-full gap-2 rounded px-1 text-left leading-tight"
          :class="
            i + 1 === point.option
              ? 'bg-gray-200 text-gray-900'
              : 'hover:bg-gray-800'
          "
          @click="emit('choose', point.name, i + 1)"
        >
          <span>{{ i + 1 }}</span>
          <span class="flex-1">{{ text }}</span>
          <span
            v-if="i + 1 === point.guide && point.option !== point.guide"
            class="text-gray-400"
            >{{ t(":guide_pick") }}</span
          >
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { useI18nNs } from "@/web/i18n";
import { treeViews, type AtlasPoint } from "./atlas";
import { ATLAS_PASSIVES, passiveIcon } from "./atlas-tree";

/** The passives to set, where they are on the tree. A click opens their options. */
const props = defineProps<{ points: AtlasPoint[] }>();
const emit = defineEmits<{
  (e: "choose", passive: string, option: number): void;
}>();
const { t } = useI18nNs("farm_guide");

const views = computed(() => treeViews(props.points));
const opened = shallowRef<string | null>(null);

function titleOf({ name, option }: AtlasPoint) {
  return option === null
    ? name
    : `${name}\n${option}. ${ATLAS_PASSIVES[name].options[option - 1]}`;
}
</script>
