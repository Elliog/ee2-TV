<template>
  <div class="flex flex-col gap-2">
    <div>{{ t(":area") }}</div>
    <p class="text-gray-500">{{ t(":area_hint") }}</p>
    <div class="grid w-max grid-cols-6 gap-px bg-gray-600 p-px">
      <label
        v-for="(name, i) in items"
        :key="i"
        class="relative h-12 w-12 cursor-pointer bg-gray-900 p-1 hover:bg-gray-700"
        :title="name ?? t(':area_any')"
      >
        <UiItemImg v-if="name" :icon="iconOf(name)" class="h-full" />
        <select
          class="absolute inset-0 h-full w-full cursor-pointer bg-gray-900 opacity-0"
          :value="name ?? ''"
          @change="setItem(i, ($event.target as HTMLSelectElement).value)"
        >
          <option value="">{{ t(":area_any") }}</option>
          <option v-for="option in options" :key="option">{{ option }}</option>
        </select>
      </label>
    </div>
    <div class="flex gap-2">
      <button class="btn" @click="placing = !placing">
        {{ t(placing ? ":area_placed" : ":area_place") }}
      </button>
      <button v-if="placing" class="btn" @click="setArea(DEFAULT_AREA)">
        {{ t(":area_reset") }}
      </button>
    </div>

    <!-- over the game, not inside the settings window; gone when the overlay closes -->
    <Teleport to="body">
      <div
        v-if="placing && overlayActive"
        class="fixed grid cursor-move grid-cols-6 grid-rows-3 border-2 border-green-500"
        style="z-index: 9999"
        :style="boxStyle"
        @pointerdown.prevent="startDrag"
        @pointermove="drag"
        @pointerup="stopDrag"
        @pointercancel="stopDrag"
      >
        <div
          v-for="i in AREA_COLS * AREA_ROWS"
          :key="i"
          class="border border-green-500 opacity-50"
        />
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, shallowRef, watch } from "vue";
import {
  AREA_COLS,
  AREA_PITCH,
  AREA_ROWS,
  DEFAULT_AREA,
  type StashArea,
} from "@ipc/stash-area";
import { ITEM_BY_REF } from "@/assets/data";
import { useI18nNs } from "@/web/i18n";
import type { StashValueWidget, WidgetManager } from "../overlay/interfaces";
import { createSettingsHider } from "../expedition-check/settings-hider";
import UiItemImg from "../ui/UiItemImg.vue";
import { DEFAULT_AREA_ITEMS } from "./area";

const props = defineProps<{ widget: StashValueWidget }>();
const { t } = useI18nNs("stash_value");
const wm = inject<WidgetManager>("wm")!;
const overlayActive = wm.active;

const items = computed(() => props.widget.areaItems ?? DEFAULT_AREA_ITEMS);
const area = computed(() => props.widget.area ?? DEFAULT_AREA);
const options = DEFAULT_AREA_ITEMS.filter((name) => name !== null).sort();

function iconOf(name: string): string {
  return ITEM_BY_REF("ITEM", name)?.[0]?.icon ?? "";
}

// `widget` is the settings window's copy of the config: Save keeps the changes.
function setItem(index: number, name: string) {
  props.widget.areaItems = items.value.map((old, i) =>
    i === index ? name || null : old,
  );
}

function setArea(value: StashArea) {
  props.widget.area = { ...value };
}

const placing = shallowRef(false);
/** The game scales its interface with the window height. */
const pxPerUnit = () => window.innerHeight / 1440;

const boxStyle = computed(() => {
  const vh = (v: number) => `${(v / 1440) * 100}vh`;
  return {
    left: vh(area.value.x),
    top: vh(area.value.y),
    width: vh(AREA_COLS * AREA_PITCH),
    height: vh(AREA_ROWS * AREA_PITCH),
  };
});

// The settings window is out of the way while the box is dragged.
const settingsHider = createSettingsHider(() => {
  const settings = wm.widgets.value.find((w) => w.wmType === "settings");
  return settings ? document.getElementById(`widget-${settings.wmId}`) : null;
});
/** Where in the box it was grabbed. */
let grip: StashArea | null = null;

function startDrag(e: PointerEvent) {
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  const k = pxPerUnit();
  grip = { x: e.clientX / k - area.value.x, y: e.clientY / k - area.value.y };
  settingsHider.hide();
}

function drag(e: PointerEvent) {
  if (!grip) return;
  const k = pxPerUnit();
  const within = (v: number, max: number) =>
    Math.round(Math.min(Math.max(v, 0), max));
  setArea({
    x: within(
      e.clientX / k - grip.x,
      window.innerWidth / k - AREA_COLS * AREA_PITCH,
    ),
    y: within(e.clientY / k - grip.y, 1440 - AREA_ROWS * AREA_PITCH),
  });
}

function stopDrag() {
  grip = null;
  settingsHider.restore();
}

watch(overlayActive, (active) => {
  if (!active) stopDrag();
});
onBeforeUnmount(stopDrag);
</script>
