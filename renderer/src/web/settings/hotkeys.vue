<template>
  <div class="max-w-md p-2">
    <div class="mb-2 rounded bg-gray-700 px-2 py-1 leading-none">
      <i class="fas fa-info-circle"></i> {{ t("settings.clear_hotkey") }}
    </div>
    <div class="mb-8 flex flex-col gap-4">
      <HotkeysGeneric :hotkeys="hotkeys" />
    </div>
    <div class="mb-8 flex">
      <label class="flex-1">{{ t("settings.stash_scroll") }}</label>
      <div class="flex gap-x-4">
        <ui-radio v-model="stashScroll" :value="true" class="font-poe"
          >Ctrl + MouseWheel</ui-radio
        >
        <ui-radio v-model="stashScroll" :value="false">{{
          t("Disabled")
        }}</ui-radio>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
export default {
  name: "settings.hotkeys",
};
</script>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import {
  configProp,
  configModelValue,
  _configModelValue,
  findWidget,
} from "./utils";
import {
  PriceCheckWidget,
  DelveGridWidget,
  MarketPricesWidget,
  ArmyCheckWidget,
  CraftCheckWidget,
  FarmGuideWidget,
  StashValueWidget,
  ExpeditionWidget,
} from "@/web/overlay/interfaces";
import { ItemCheckWidget } from "../item-check/widget.js";

import UiRadio from "@/web/ui/UiRadio.vue";
import HotkeysGeneric, { HotkeySchema } from "../settings/HotkeysGeneric.vue";

const props = defineProps(configProp());

const hotkeys = computed<HotkeySchema[]>(() => {
  const priceCheckWidget = findWidget<PriceCheckWidget>(
    "price-check",
    props.config,
  )!;
  const itemCheckWidget = findWidget<ItemCheckWidget>(
    "item-check",
    props.config,
  )!;
  const delveGridWidget = findWidget<DelveGridWidget>(
    "delve-grid",
    props.config,
  )!;
  return [
    {
      translationKey: "price_check.name",
      items: [
        {
          translationKey: "price_check.hotkey",
          config: {
            modKey: _configModelValue(priceCheckWidget, "hotkeyHold"),
            nonModKey: _configModelValue(priceCheckWidget, "hotkey"),
          },
        },
        {
          translationKey: "price_check.hotkey_locked",
          config: _configModelValue(priceCheckWidget, "hotkeyLocked"),
        },
      ],
    },
    {
      translationKey: "settings.overlay",
      config: _configModelValue(props.config, "overlayKey"),
      required: true,
    },
    {
      translationKey: "map_check.name",
      config: _configModelValue(itemCheckWidget, "hotkey"),
    },
    {
      translationKey: "item.info",
      config: _configModelValue(itemCheckWidget, "hotkey"),
    },
    {
      translationKey: "settings.delve_grid",
      config: _configModelValue(delveGridWidget, "toggleKey"),
    },
    // The same keys are also on the settings page of each widget.
    {
      translationKey: "settings.tv_widgets",
      items: [
        ...props.config.widgets
          .filter((w): w is ExpeditionWidget => w.wmType === "expedition-check")
          .map((w) => ({
            translationKey: "expedition_check.name",
            config: _configModelValue(w, "hotkey"),
          })),
        ...props.config.widgets
          .filter((w): w is MarketPricesWidget => w.wmType === "market-prices")
          .map((w) => ({
            translationKey: "market_prices.name",
            config: _configModelValue(w, "hotkey"),
          })),
        ...props.config.widgets
          .filter((w): w is ArmyCheckWidget => w.wmType === "army-check")
          .map((w) => ({
            translationKey: "army_check.name",
            config: _configModelValue(w, "hotkey"),
          })),
        ...props.config.widgets
          .filter((w): w is CraftCheckWidget => w.wmType === "craft-check")
          .map((w) => ({
            translationKey: "craft_check.name",
            config: _configModelValue(w, "hotkey"),
          })),
        ...props.config.widgets
          .filter((w): w is FarmGuideWidget => w.wmType === "farm-guide")
          .map((w) => ({
            translationKey: "farm_guide.name",
            config: _configModelValue(w, "hotkey"),
          })),
        ...props.config.widgets
          .filter((w): w is StashValueWidget => w.wmType === "stash-value")
          .flatMap((w) => [
            {
              translationKey: "stash_value.read_key",
              config: _configModelValue(w, "readKey"),
            },
            {
              translationKey: "stash_value.area_key",
              config: _configModelValue(w, "areaKey"),
            },
          ]),
      ],
    },
  ];
});

const stashScroll = configModelValue(() => props.config, "stashScroll");

const { t } = useI18n();
</script>
