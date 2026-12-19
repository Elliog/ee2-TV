<template>
  <div class="flex max-w-md flex-col gap-4 p-2">
    <HotkeysGeneric :hotkeys="hotkeys" />
    <div class="text-xs text-gray-400">{{ t("army_check.hotkey_notice") }}</div>

    <label class="flex items-center gap-2">
      <span>{{ t("army_check.margin_label") }}</span>
      <input
        v-model.number="margin"
        type="number"
        min="1"
        max="3"
        step="0.05"
        class="w-20 rounded bg-gray-900 px-1"
      />
    </label>

    <div class="flex items-center gap-2">
      <span>{{ t("army_check.portraits", { n: props.configWidget.portraits.length }) }}</span>
      <button type="button" class="rounded bg-gray-700 px-2 hover:bg-gray-600" @click="props.configWidget.portraits = []">
        {{ t("army_check.portraits_reset") }}
      </button>
    </div>

    <div>
      <div class="mb-1">{{ t("army_check.owned") }}</div>
      <div class="mb-1 text-xs text-gray-400">{{ t("army_check.owned_notice") }}</div>
      <div v-for="g in groups" :key="g.faction" class="mb-2">
        <div class="text-xs text-gray-500">{{ g.faction }}</div>
        <div class="grid grid-cols-2 gap-x-2">
          <ui-checkbox
            v-for="tr in g.troops"
            :key="tr.id"
            :model-value="owned.has(tr.id)"
            @update:model-value="toggle(tr.id, $event)"
            >{{ tr.name }} <span class="text-gray-500">{{ tr.power }}</span></ui-checkbox
          >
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
import UiCheckbox from "@/web/ui/UiCheckbox.vue";
import { loadConquerorsData, recruitable, type Troop } from "./data";

const props = defineProps(configProp<ArmyCheckWidget>());
const { t } = useI18n();

const hotkeys = computed<HotkeySchema[]>(() => [
  {
    translationKey: "army_check.hotkey",
    config: _configModelValue(props.configWidget, "hotkey"),
  },
]);

const margin = computed({
  get: () => props.configWidget.margin,
  set: (v: number) => {
    if (Number.isFinite(v) && v >= 1 && v <= 3) props.configWidget.margin = v;
  },
});

const troops = shallowRef<Troop[]>([]);
loadConquerorsData().then(
  (d) => (troops.value = recruitable(d.troops)),
  () => {},
);

const groups = computed(() => {
  const by = new Map<string, Troop[]>();
  for (const tr of troops.value) {
    by.set(tr.faction, [...(by.get(tr.faction) ?? []), tr]);
  }
  return [...by.entries()].map(([faction, list]) => ({
    faction,
    troops: list.sort((a, b) => a.power - b.power || a.name.localeCompare(b.name)),
  }));
});

const owned = computed(() => new Set(props.configWidget.owned));

function toggle(id: string, on: boolean) {
  const next = new Set(props.configWidget.owned);
  if (on) next.add(id);
  else next.delete(id);
  props.configWidget.owned = [...next];
}
</script>
