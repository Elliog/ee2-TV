<template>
  <div class="flex max-w-md flex-col gap-4 p-2">
    <HotkeysGeneric :hotkeys="hotkeys" />
    <div class="text-xs text-gray-400">
      {{ t("craft_check.hotkey_notice") }}
    </div>
  </div>
</template>

<script lang="ts">
export default {
  name: "craft_check.name",
};
</script>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { configProp, _configModelValue } from "../settings/utils.js";
import type { CraftCheckWidget } from "@/web/overlay/interfaces";
import HotkeysGeneric, { HotkeySchema } from "../settings/HotkeysGeneric.vue";

const props = defineProps(configProp<CraftCheckWidget>());
const { t } = useI18n();

const hotkeys = computed<HotkeySchema[]>(() => [
  {
    translationKey: "craft_check.hotkey",
    config: _configModelValue(props.configWidget, "hotkey"),
  },
]);
</script>
