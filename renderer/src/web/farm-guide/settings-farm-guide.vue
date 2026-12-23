<template>
  <div class="flex max-w-md flex-col gap-4 p-2">
    <HotkeysGeneric :hotkeys="hotkeys" />
    <div class="text-xs text-gray-400">
      {{ t("farm_guide.hotkey_notice") }}
    </div>
  </div>
</template>

<script lang="ts">
export default {
  name: "farm_guide.name",
};
</script>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { configProp, _configModelValue } from "../settings/utils.js";
import type { FarmGuideWidget } from "@/web/overlay/interfaces";
import HotkeysGeneric, { HotkeySchema } from "../settings/HotkeysGeneric.vue";

const props = defineProps(configProp<FarmGuideWidget>());
const { t } = useI18n();

const hotkeys = computed<HotkeySchema[]>(() => [
  {
    translationKey: "farm_guide.hotkey",
    config: _configModelValue(props.configWidget, "hotkey"),
  },
]);
</script>
