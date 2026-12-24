<template>
  <Widget
    :config="config"
    move-handles="corners"
    :inline-edit="false"
    :removable="false"
  >
    <div :style="{ width: containerWidth }">
      <div
        v-if="!config.region"
        class="widget-default-style p-3 text-lg text-gray-100 text-gray-500"
      >
        {{ t(":no_region") }}
      </div>
      <!-- WHILE PLAYING, renders nothing at all unless the Combinations panel
           is actually on screen: "no rows" is the normal state for most of a
           session, and a placeholder for it meant a permanent box sitting over
           the game while just clearing a map.
           WHILE THE OVERLAY IS FOCUSED, always renders - because then the user
           is looking at the widget rather than through it. That covers showing
           it from the widget menu (with nothing rendered there is no widget to
           see, position, or believe in) and reading the last results while
           changing settings. `overlayActive` is false during normal
           click-through play, which is what keeps the two cases apart.
           showScanAck is the third case: a hotkey scan that found nothing says
           so briefly, so a keypress is never silently ignored. -->
      <!-- A broken check outranks every other state, and shows during
           click-through play too: the player must see that prices are not coming
           (W8, e.g. a missing OCR language pack). It clears on the next good scan. -->
      <div
        v-else-if="ocrStatus?.error"
        class="widget-default-style p-3 text-sm text-gray-100"
        style="max-width: 28rem; white-space: normal; overflow-wrap: anywhere"
      >
        {{ t(":ocr_failed", [ocrStatus.error]) }}
      </div>
      <template v-else-if="panelOpen || showScanAck || overlayActive">
        <!-- Two different empty states, because they answer different
             questions. With the panel open, "nothing recognized" is a result
             and possibly a problem (bad region, unreadable text). With the
             overlay merely focused and no panel at all, nothing is wrong - the
             widget just needs to be VISIBLE and big enough to hover, so it can
             be dragged and its edit button reached. Naming the widget is what
             makes it identifiable among other widgets in edit mode. -->
        <div
          v-if="rows.length === 0 && !panelOpen && !showScanAck"
          class="widget-default-style p-3 text-gray-500"
        >
          <div class="text-lg text-gray-100">{{ t(":name") }}</div>
          <div class="text-sm">
            {{
              config.continuousScan
                ? t(":idle_watching")
                : t(":idle_hotkey", [config.hotkey ?? "-"])
            }}
          </div>
        </div>
        <div
          v-else-if="rows.length === 0"
          class="widget-default-style p-3 text-lg text-gray-100 text-gray-500"
        >
          {{
            t(
              emptyReason(lastEmptyLineCount) === "no-text"
                ? ":no_text"
                : ":no_reward_rows",
            )
          }}
        </div>
        <!-- Sized to the same on-screen height as the capture region (regionHeightVh)
             so each row's `top: Y%` lands next to its actual row in the game panel,
             rather than the rows being stacked top-to-bottom in a separate list. -->
        <div v-else :style="{ position: 'relative', height: regionHeightVh }">
          <div
            v-for="(row, i) in rows"
            :key="i"
            class="widget-default-style absolute left-0 w-full whitespace-nowrap px-3 py-1.5"
            :style="rowStyle(row)"
          >
            <ExpeditionRow
              :row="row"
              :names="config.rewardNames"
              :price-class="priceColorClass(row, config.colorCodeValues)"
              @price-click="onPriceClick(row)"
            />
          </div>
        </div>
        <!-- Outside the positioned block on purpose: rows there are placed by
             their Y% and a line inside would collide with them. -->
        <div
          v-if="
            rows.length > 0 &&
            showTooWideHint({
              trackRunes: config.trackRunes === true,
              pricedRows: rows.filter((r) => r.priceText !== '?').length,
              runeReply,
              pricedPressTime,
            })
          "
          class="widget-default-style px-3 py-1 text-xs text-gray-500"
        >
          {{ t(":runes_none") }}
        </div>
      </template>
      <div
        v-if="config.showRawOcr && rawRows.length"
        class="widget-default-style mt-1 p-2 text-sm text-gray-500"
      >
        <div v-for="(row, i) in rawRows" :key="i">{{ row.text }}</div>
      </div>
    </div>
  </Widget>
</template>

<script lang="ts">
import type { WidgetSpec } from "../overlay/interfaces";

export default {
  widget: {
    type: "expedition-check",
    instances: "single",
    trNameKey: "expedition_check.name",
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, nextTick, onMounted } from "vue";
import { useI18nNs } from "@/web/i18n";
import { pushHostConfig } from "@/web/Config";
import type { WidgetManager } from "../overlay/interfaces";
import type { ExpeditionWidget } from "../overlay/widgets";
import Widget from "../overlay/Widget.vue";
import ExpeditionRow from "./ExpeditionRow.vue";
import { followRegion } from "./region-follow";
import { rowsWidth } from "./reward-names";
import { priceColorClass, type DisplayRow } from "./reward-rows";
import { emptyReason, ocrStatus, showTooWideHint } from "./scan-status";
import { usePanelScan } from "./usePanelScan";
import { useRewardRows } from "./useRewardRows";
import { useRuneLayer } from "./useRuneLayer";
import { initConfig, positionRightOfRegion } from "./widget-config";

const props = defineProps<{
  config: ExpeditionWidget;
}>();

const wm = inject<WidgetManager>("wm")!;
// True while the overlay itself is focused - i.e. the user is interacting with
// the overlay UI rather than playing through it (see OverlayWindow.vue, which
// sets this from MAIN->OVERLAY::focus-change). Aliased to a top-level binding
// so the template gets automatic ref unwrapping.
const overlayActive = wm.active;
const { t } = useI18nNs("expedition_check");

const freshlyCreated = props.config.wmFlags[0] === "uninitialized";
initConfig(props.config);

// The scan hotkey is a GLOBAL shortcut, registered by main from the host config
// (see Config.ts's "expedition-check" branch, which turns this widget's hotkey
// and region into an "ocr-text" action). Main is only told about that config on
// two occasions: app startup, and pressing Save in settings. Creating a widget
// is neither - so a freshly added widget's hotkey did nothing at all until the
// user happened to open its settings and save, which looked like the widget had
// failed to start.
//
// Pushing it here is the same fix WidgetStashSearch.vue already applies for the
// same reason, and it stays inside this widget rather than in the shared
// creation path, so the change remains local to the fork.
//
// Deferred to mounted + nextTick so the assignments above are in the config
// getConfigForHost() reads, and only for a new widget - at startup
// OverlayWindow.vue has already pushed the same thing.
if (freshlyCreated) {
  onMounted(() => {
    nextTick(() => {
      pushHostConfig();
    });
  });
}

// By value, not identity: every config-changed broadcast hands this widget a
// new but equal region object, which used to snap a dragged widget back (see
// region-follow.ts).
followRegion(
  () => props.config.region,
  (region) => positionRightOfRegion(props.config, region),
);

// not named `config`: the template would read this instead of the prop
const currentConfig = () => props.config;
const runeLayer = useRuneLayer(currentConfig);
const { runeReply } = runeLayer;
const { panelOpen, showScanAck, rawRows, pricedPressTime, lastEmptyLineCount } =
  usePanelScan(currentConfig, {
    show: () => wm.show(props.config.wmId),
    close: runeLayer.clear,
  });
const { rows, onPriceClick } = useRewardRows(currentConfig, rawRows, runeLayer);

// The rows container (template) is set to this exact height so each row's
// `top: Y%` (in rowStyle below) lines up with that row's actual position in the
// game panel - Y is a fraction of the *region's* height, and vh keeps that
// consistent with how Widget.vue's own anchor positioning already works (it's
// computed from window.innerWidth/innerHeight, not a CSS-relative ancestor).
const regionHeightVh = computed(
  () => `${(props.config.region?.height ?? 0) * 100}vh`,
);

// Fits the longest currently-visible row, using a `ch`-based per-character
// estimate; "short" names use a fixed compact width and truncate within it
// (see reward-names.ts and the row markup).
const containerWidth = computed(() =>
  rowsWidth(rows.value, props.config.rewardNames, props.config.trackRunes),
);

function rowStyle(row: DisplayRow) {
  return {
    top: `calc(${row.y * 100}% + ${(row.height * 100) / 2}% )`,
    transform: "translateY(-50%)",
  };
}
</script>
