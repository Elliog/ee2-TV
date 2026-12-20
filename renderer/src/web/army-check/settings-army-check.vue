<template>
  <div class="flex max-w-md flex-col gap-4 p-2">
    <HotkeysGeneric :hotkeys="hotkeys" />
    <div class="text-xs text-gray-400">{{ t("army_check.hotkey_notice") }}</div>

    <label class="flex items-center gap-2">
      <span>{{ t("army_check.loss_label") }}</span>
      <input
        v-model.number="lossPercent"
        type="number"
        min="5"
        max="50"
        step="5"
        class="w-20 rounded bg-gray-900 px-1"
      />
    </label>

    <div class="flex items-center gap-2">
      <span>{{
        t("army_check.portraits", { n: props.configWidget.portraits.length })
      }}</span>
      <button
        type="button"
        class="rounded bg-gray-700 px-2 hover:bg-gray-600"
        @click="props.configWidget.portraits = []"
      >
        {{ t("army_check.portraits_reset") }}
      </button>
    </div>

    <div>
      <div class="mb-1 flex items-center gap-2">
        <span>{{ t("army_check.reserve_total", { n: reserve.length }) }}</span>
        <button
          type="button"
          class="rounded bg-gray-700 px-2 hover:bg-gray-600"
          @click="props.configWidget.reserve = {}"
        >
          {{ t("army_check.reserve_clear") }}
        </button>
      </div>
      <div class="mb-1 text-xs text-gray-400">
        {{ t("army_check.reserve_notice") }}
      </div>
      <div class="grid grid-cols-2 gap-x-2">
        <div v-for="r in reserve" :key="r.id" class="flex gap-1.5">
          <span class="w-10 shrink-0 text-right">{{ r.count }}</span>
          <span class="truncate">{{ r.name }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
export default {
  name: "army_check.name",
};
</script>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { configProp, _configModelValue } from "../settings/utils.js";
import type { ArmyCheckWidget } from "@/web/overlay/interfaces";
import HotkeysGeneric, { HotkeySchema } from "../settings/HotkeysGeneric.vue";
import { loadConquerorsData, type Troop } from "./data";

const props = defineProps(configProp<ArmyCheckWidget>());
const { t } = useI18n();

const hotkeys = computed<HotkeySchema[]>(() => [
  {
    translationKey: "army_check.hotkey",
    config: _configModelValue(props.configWidget, "hotkey"),
  },
]);

const lossPercent = computed({
  get: () => Math.round(props.configWidget.maxLoss * 100),
  set: (v: number) => {
    if (Number.isFinite(v) && v >= 5 && v <= 50)
      props.configWidget.maxLoss = v / 100;
  },
});

const troops = shallowRef<Troop[]>([]);
loadConquerorsData().then(
  (d) => (troops.value = d.troops),
  () => {},
);

const reserve = computed(() => {
  const names = new Map(troops.value.map((tr) => [tr.id, tr.name]));
  return Object.entries(props.configWidget.reserve)
    .map(([id, count]) => ({ id, count, name: names.get(id) ?? id }))
    .sort((a, b) => a.name.localeCompare(b.name));
});
</script>
