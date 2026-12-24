<template>
  <Widget
    :config="config"
    move-handles="corners"
    :inline-edit="false"
    :removable="false"
  >
    <div
      class="widget-default-style flex flex-col gap-2 p-2 text-sm text-gray-100"
      style="width: 32rem"
    >
      <div class="flex items-center gap-2">
        <span class="font-semibold">{{ t(":name") }}</span>
        <CloseButton class="ml-auto" @click="wm.hide(config.wmId)" />
      </div>

      <div v-if="itemText !== null" class="rounded bg-gray-900 px-2 py-1">
        <span v-if="!itemKind(itemText)" class="text-gray-400">{{
          t(":not_farm_item")
        }}</span>
        <span v-else-if="!suited" class="text-gray-400">{{
          t(":suits_none")
        }}</span>
        <span v-else>{{ t(":suits") }}</span>
      </div>

      <div class="flex flex-wrap gap-1">
        <button
          v-for="p in PROFILES"
          :key="p.id"
          type="button"
          class="rounded px-2 py-0.5"
          :class="[
            p.id === profile.id
              ? 'bg-gray-200 text-gray-900'
              : 'bg-gray-700 hover:bg-gray-600',
            grades[p.id] === 'best' && 'ring-2 ring-green-400',
            grades[p.id] === 'ok' && 'ring-2 ring-orange-400',
          ]"
          @click="config.profile = p.id"
        >
          {{ t(`:profile.${p.id}`) }}
        </button>
      </div>

      <div class="flex min-h-0 flex-col gap-2 overflow-y-auto">
        <div v-if="gameLanguage !== 'en'" class="text-orange-400">
          {{ t(":english_only") }}
        </div>

        <section class="rounded bg-gray-800 p-2">
          <div class="flex items-center gap-2">
            <span class="font-semibold">{{ t(":waystones") }}</span>
            <span class="text-gray-400">{{ waystoneText }}</span>
            <button
              type="button"
              class="btn ml-auto"
              @click="search(waystoneSearch(profile, minimums))"
            >
              {{ t(":find") }}
            </button>
          </div>
          <div class="mt-1 grid grid-cols-2 gap-x-4 gap-y-1">
            <label
              v-for="(label, prop) in WAYSTONE_PROPS"
              :key="prop"
              class="flex items-center justify-between gap-1"
            >
              <span :class="!minimums[prop] && 'text-gray-500'">{{
                label
              }}</span>
              <span class="whitespace-nowrap">
                <input
                  type="number"
                  min="0"
                  max="999"
                  class="w-12 rounded bg-gray-900 px-1 text-right"
                  :value="minimums[prop] || ''"
                  placeholder="–"
                  @change="setMinimum(prop, $event)"
                />
                %+</span
              >
            </label>
          </div>
        </section>

        <section class="flex flex-col gap-1 rounded bg-gray-800 p-2">
          <span class="font-semibold">{{ t(":tablets") }}</span>
          <div
            v-for="(slot, i) in profile.tablets"
            :key="i"
            class="flex items-center gap-2"
          >
            <span>{{ slot.count }}×</span>
            <div class="min-w-0 leading-tight">
              <div>
                {{ slot.name === "Tablet" ? t(":any_tablet") : slot.name }}
              </div>
              <div v-if="slot.must" class="text-xs text-gray-400">
                {{ neededMods(slot) }}
              </div>
            </div>
            <div class="ml-auto flex shrink-0 gap-1">
              <button
                v-if="hasBest(slot)"
                type="button"
                class="btn"
                @click="search(tabletSearch(slot, true))"
              >
                {{ t(":find_best") }}
              </button>
              <button
                type="button"
                class="btn"
                @click="search(tabletSearch(slot, false))"
              >
                {{ t(":find") }}
              </button>
            </div>
          </div>
        </section>

        <section class="rounded bg-gray-800 p-2">
          <span class="font-semibold">{{ t(":atlas") }}</span>
          <div
            class="mt-1 grid gap-x-3"
            style="grid-template-columns: auto 1fr"
          >
            <span class="text-gray-400">{{ t(":where") }}</span>
            <span>{{ t(`:where_to.${profile.id}`) }}</span>
            <template v-if="profile.master">
              <span class="text-gray-400">{{ profile.master.name }}</span>
              <span>{{ profile.master.nodes.join(", ") || "–" }}</span>
            </template>
            <template v-for="[passive, choice] in profile.atlas" :key="passive">
              <span class="text-gray-400">{{ passive }}</span>
              <span>{{ choice }}</span>
            </template>
          </div>
        </section>

        <section class="rounded bg-gray-800 p-2">
          <span class="font-semibold">{{ t(":in_map") }}</span>
          <p class="whitespace-pre-line">{{ t(`:tips.${profile.id}`) }}</p>
          <textarea
            class="mt-2 w-full rounded bg-gray-900 px-1"
            rows="2"
            :placeholder="t(':notes')"
            :value="config.notes[profile.id] ?? ''"
            @change="setNote"
          />
        </section>
      </div>
    </div>
  </Widget>
</template>

<script lang="ts">
import type { WidgetSpec } from "../overlay/interfaces";

export default {
  widget: {
    type: "farm-guide",
    instances: "single",
    trNameKey: "farm_guide.name",
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef } from "vue";
import CloseButton from "../overlay/CloseButton.vue";
import Widget from "../overlay/Widget.vue";
import type { FarmGuideWidget, WidgetManager } from "../overlay/interfaces";
import { useI18nNs } from "@/web/i18n";
import { AppConfig } from "@/web/Config";
import { MainProcess } from "@/web/background/IPC";
import {
  PROFILES,
  WAYSTONE_PROPS,
  type Minimums,
  type Profile,
  type WaystoneProp,
} from "./profiles";
import {
  gradeItem,
  hasBest,
  itemKind,
  neededMods,
  tabletSearch,
  waystoneSearch,
  type Grade,
} from "./match";

const props = defineProps<{ config: FarmGuideWidget }>();
const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("farm_guide");

if (props.config.wmFlags[0] === "uninitialized") {
  props.config.anchor = { pos: "tl", x: 30, y: 10 };
  props.config.wmFlags = ["invisible-on-blur"];
}
props.config.hotkey ??= null;
props.config.profile ??= PROFILES[0].id;
props.config.minimums ??= {};
props.config.notes ??= {};

const gameLanguage = computed(() => AppConfig().language);
const profile = computed(
  () => PROFILES.find((p) => p.id === props.config.profile) ?? PROFILES[0],
);
const minimumsOf = (p: Profile): Minimums =>
  props.config.minimums[p.id] ?? p.waystone.min;
const minimums = computed(() => minimumsOf(profile.value));

const waystoneText = computed(() => {
  const { tier, mods, corrupted } = profile.value.waystone;
  const text = t(":waystone_needs", { tier, mods });
  return corrupted ? `${text}, ${t(":corrupted")}` : text;
});

/** The last item read with the hotkey. */
const itemText = shallowRef<string | null>(null);
const grades = computed<Record<string, Grade | null>>(() =>
  Object.fromEntries(
    PROFILES.map((p) => [
      p.id,
      itemText.value === null
        ? null
        : gradeItem(p, minimumsOf(p), itemText.value),
    ]),
  ),
);
const suited = computed(() => Object.values(grades.value).some(Boolean));

function setMinimum(prop: WaystoneProp, e: Event) {
  const value = Math.floor(Number((e.target as HTMLInputElement).value));
  props.config.minimums[profile.value.id] = {
    ...minimums.value,
    [prop]: value > 0 ? Math.min(value, 999) : 0,
  };
}

function setNote(e: Event) {
  props.config.notes[profile.value.id] = (
    e.target as HTMLTextAreaElement
  ).value;
}

function search(text: string) {
  MainProcess.sendEvent({
    name: "CLIENT->MAIN::user-action",
    payload: { action: "stash-search", text },
  });
}

const itemController = MainProcess.onEvent("MAIN->CLIENT::item-text", (e) => {
  if (e.target !== "farm-guide") return;
  itemText.value = e.clipboard;
  wm.show(props.config.wmId);
});
onUnmounted(() => itemController.abort());
</script>
