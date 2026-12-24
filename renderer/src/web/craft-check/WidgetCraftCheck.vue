<template>
  <Widget
    :config="config"
    move-handles="corners"
    :inline-edit="false"
    :removable="false"
  >
    <div
      class="widget-default-style flex flex-col gap-1.5 p-2 text-sm text-gray-100"
      style="width: 48rem"
    >
      <div class="flex items-center gap-2">
        <span class="truncate font-semibold">{{
          item ? item.name : t(":name")
        }}</span>
        <span v-if="item" class="text-xs text-gray-400"
          >{{ item.base }} · ilvl {{ item.ilvl }} · {{ item.rarity }}</span
        >
        <CloseButton class="ml-auto" @click="wm.hide(config.wmId)" />
      </div>
      <WidgetLoading v-if="loading" class="py-6" />
      <div v-else-if="status" class="text-gray-400">{{ status }}</div>
      <!-- The widget is as tall as the screen allows: the rest scrolls. -->
      <div
        v-if="!loading && ds && start"
        :key="loads"
        class="min-h-0 overflow-y-auto"
      >
        <CraftBench :ds="ds" :start="start" @item="item = $event" />
      </div>
    </div>
  </Widget>
</template>

<script lang="ts">
import type { WidgetSpec } from "../overlay/interfaces";

export default {
  widget: {
    type: "craft-check",
    instances: "single",
    trNameKey: "craft_check.name",
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef } from "vue";
import CloseButton from "../overlay/CloseButton.vue";
import Widget from "../overlay/Widget.vue";
import WidgetLoading from "../overlay/WidgetLoading.vue";
import type { CraftCheckWidget, WidgetManager } from "../overlay/interfaces";
import { useI18nNs } from "@/web/i18n";
import { MainProcess } from "@/web/background/IPC";
import { usePoeninja } from "@/web/background/Prices";
import CraftBench from "./CraftBench.vue";
import { loadCraftData } from "./data";
import { parseItem, type ParseError } from "./engine/parse";
import type { Dataset, Item } from "./engine/types";

const props = defineProps<{ config: CraftCheckWidget }>();
const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("craft_check");
const { queuePricesFetch } = usePoeninja();

if (props.config.wmFlags[0] === "uninitialized") {
  props.config.anchor = { pos: "tl", x: 30, y: 10 };
  props.config.wmFlags = ["invisible-on-blur"];
}
props.config.hotkey ??= null;

const ds = shallowRef<Dataset | null>(null);
/** The item as read from the game, and as it is after the trials. */
const start = shallowRef<Item | null>(null);
const item = shallowRef<Item | null>(null);
/** Counts the items read: each one gets a new bench. */
const loads = shallowRef(0);
/** The first item waits for the craft data. */
const loading = shallowRef(false);
const error = shallowRef<{ data: string } | { item: ParseError } | null>(null);

const status = computed(() => {
  if (!error.value) return start.value ? "" : t(":empty");
  return "data" in error.value
    ? t(":data_error", { e: error.value.data })
    : t(`:error.${error.value.item}`);
});

async function open(text: string) {
  queuePricesFetch();
  loading.value = !ds.value;
  try {
    ds.value = await loadCraftData();
  } catch (e) {
    error.value = { data: String(e) };
    return;
  } finally {
    loading.value = false;
  }
  const result = parseItem(ds.value, text);
  const read = "item" in result ? result.item : null;
  error.value = "error" in result ? { item: result.error } : null;
  start.value = read;
  item.value = read;
  loads.value++;
}

const itemController = MainProcess.onEvent("MAIN->CLIENT::item-text", (e) => {
  if (e.target !== "craft-check") return;
  wm.show(props.config.wmId);
  open(e.clipboard);
});
onUnmounted(() => itemController.abort());
</script>
