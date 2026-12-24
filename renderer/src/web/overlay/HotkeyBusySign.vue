<template>
  <div
    v-if="busyWidget"
    class="widget-default-style pointer-events-none absolute inset-x-0 mx-auto w-fit px-4 py-2 text-base"
    style="top: 5%; z-index: 997"
  >
    <WidgetLoading>{{
      t(`${busyWidget.replaceAll("-", "_")}.name`)
    }}</WidgetLoading>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { useHotkeyBusy } from "./hotkey-busy";
import WidgetLoading from "./WidgetLoading.vue";

const { t } = useI18n();
const busyWidget = useHotkeyBusy();
</script>
