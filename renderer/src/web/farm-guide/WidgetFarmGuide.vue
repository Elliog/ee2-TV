<template>
  <Widget
    :config="config"
    move-handles="corners"
    :inline-edit="false"
    :removable="false"
  >
    <div
      class="widget-default-style flex w-max flex-col gap-2 p-2 text-gray-200"
    >
      <div class="flex items-center gap-3">
        <div class="mr-2 flex gap-2">
          <button
            v-for="m in MECHANICS"
            :key="m.icon"
            type="button"
            :title="m.name ?? t(`:profile.${m.profiles[0]}`)"
            :class="m === mechanic ? '' : 'opacity-40 hover:opacity-100'"
            @click="config.profile = m.profiles[0]"
          >
            <img :src="atlasIcon(m.icon)" class="h-9 w-9" />
          </button>
        </div>
        <span class="text-lg text-gray-100">{{
          mechanic.name ?? t(`:profile.${profile.id}`)
        }}</span>
        <template v-if="mechanic.profiles.length > 1">
          <button
            v-for="id in mechanic.profiles"
            :key="id"
            type="button"
            :class="
              id === profile.id
                ? 'text-gray-100 underline'
                : 'text-gray-400 hover:text-gray-100'
            "
            @click="config.profile = id"
          >
            {{ t(`:variant.${id}`) }}
          </button>
        </template>
        <CloseButton class="ml-auto" @click="wm.hide(config.wmId)" />
      </div>

      <!-- the item read with the hotkey: which farms it is for -->
      <section v-if="itemText !== null" :class="$style.panel" class="text-sm">
        <div v-if="!verdict.length" class="text-gray-400">
          {{ t(itemKind(itemText) ? ":suits_none" : ":not_farm_item") }}
        </div>
        <div v-for="line in verdict" :key="line.grade">
          <span
            :class="
              line.grade === 'best' ? 'text-green-400' : 'text-orange-400'
            "
            >{{ t(line.grade === "best" ? ":best_for" : ":ok_for") }}</span
          >
          <template v-for="(p, i) in line.profiles" :key="p.id"
            >{{ i ? ", " : " "
            }}<button
              type="button"
              class="hover:underline"
              @click="config.profile = p.id"
            >
              {{ t(`:profile.${p.id}`) }}
            </button></template
          >
        </div>
      </section>

      <div class="flex items-start gap-2">
        <div class="flex flex-col gap-2" style="width: 22rem">
          <!-- what goes in the map device: a click highlights it in the stash -->
          <section :class="$style.panel">
            <div class="text-sm text-gray-400">
              {{ t(":in_stash")
              }}<span v-if="gameLanguage !== 'en'" class="text-orange-400"
                >, {{ t(":english_only") }}</span
              >
            </div>
            <div :class="$style.row">
              <button
                type="button"
                :class="$style.find"
                @click="search(waystoneSearch(profile, minimums))"
              >
                <img :src="iconOf(waystoneName)" :class="$style.icon" />
                <span>
                  {{ t(":waystone") }} {{ waystoneText }}
                  <span v-if="minimumsText" :class="$style.detail">{{
                    minimumsText
                  }}</span>
                </span>
              </button>
              <button
                type="button"
                :class="$style.side"
                @click="adjusting = !adjusting"
              >
                {{ t(":adjust") }}
              </button>
            </div>
            <div
              v-if="adjusting"
              class="mb-1 ml-10 flex flex-col gap-0.5 text-sm"
            >
              <label
                v-for="(label, prop) in WAYSTONE_PROPS"
                :key="prop"
                class="flex justify-between"
              >
                <span class="text-gray-400">{{ label }}</span>
                <span
                  ><input
                    type="number"
                    min="0"
                    max="999"
                    class="w-12 rounded bg-gray-800 px-1 text-right"
                    :value="minimums[prop] || ''"
                    placeholder="–"
                    @change="setMinimum(prop, $event)"
                  />
                  %</span
                >
              </label>
            </div>
            <div
              v-for="(slot, i) in profile.tablets"
              :key="i"
              :class="$style.row"
            >
              <button
                type="button"
                :class="$style.find"
                @click="search(tabletSearch(slot, false))"
              >
                <img :src="iconOf(slot.name)" :class="$style.icon" />
                <span>
                  {{ slot.name === "Tablet" ? t(":any_tablet") : slot.name }}
                  <span v-if="slot.count > 1" class="text-gray-400"
                    >×{{ slot.count }}</span
                  >
                  <span v-if="slotMods(slot)" :class="$style.detail">{{
                    slotMods(slot)
                  }}</span>
                </span>
              </button>
              <button
                v-if="hasBest(slot)"
                type="button"
                :class="$style.side"
                :title="
                  t(':find_best_title', [slot.good!.map(modLabel).join(', ')])
                "
                @click="search(tabletSearch(slot, true))"
              >
                {{ t(":find_best") }}
              </button>
            </div>
          </section>

          <section :class="$style.panel" class="text-sm">
            <div class="flex items-center gap-1">
              <span class="mr-auto text-gray-400">{{ t(":in_map") }}</span>
              <img
                v-for="biome in profile.biomes"
                :key="biome"
                :src="atlasIcon(`${biome}-biome`)"
                :title="biome"
                class="h-8 w-8 rounded-full"
              />
            </div>
            <p>{{ t(`:where_to.${profile.id}`) }}</p>
            <p v-for="tip in tips" :key="tip" class="mt-1">{{ tip }}</p>
            <textarea
              class="mt-1 block w-full resize-none bg-transparent placeholder-gray-500"
              rows="1"
              :placeholder="t(':notes')"
              :value="config.notes[profile.id] ?? ''"
              @change="setNote"
            />
          </section>
        </div>
        <div class="flex items-start gap-2 text-sm">
          <!-- the master's 12 points as in game, those to take lit up -->
          <section v-if="profile.master" :class="$style.panel">
            <div class="text-gray-400">{{ profile.master.name }}</div>
            <div class="mt-1 grid w-max grid-cols-3 gap-1">
              <img
                v-for="point in masterPoints"
                :key="point.name"
                :src="point.icon"
                :title="point.name"
                class="h-8 w-8"
                :class="!point.taken && 'opacity-25'"
              />
            </div>
            <div v-if="!profile.master.nodes.length" class="mt-1 text-gray-400">
              {{ t(":any_points") }}
            </div>
          </section>

          <section :class="$style.panel">
            <AtlasMap
              :key="profile.id"
              :points="atlasPoints(profile, config.atlas[profile.id] ?? {})"
              @choose="setAtlasOption"
            />
          </section>
        </div>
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
import { atlasPoints, chooseOption } from "./atlas";
import AtlasMap from "./AtlasMap.vue";
import CloseButton from "../overlay/CloseButton.vue";
import Widget from "../overlay/Widget.vue";
import type { FarmGuideWidget, WidgetManager } from "../overlay/interfaces";
import { useI18nNs } from "@/web/i18n";
import { AppConfig } from "@/web/Config";
import { MainProcess } from "@/web/background/IPC";
import { ITEM_BY_REF } from "@/assets/data";
import {
  MASTERS,
  MECHANICS,
  PROFILES,
  WAYSTONE_PROPS,
  atlasIcon,
  type Minimums,
  type Mod,
  type Profile,
  type TabletSlot,
  type WaystoneProp,
} from "./profiles";
import {
  gradeItem,
  hasBest,
  itemKind,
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
props.config.atlas ??= {};

const gameLanguage = computed(() => AppConfig().language);
const profile = computed(
  () => PROFILES.find((p) => p.id === props.config.profile) ?? PROFILES[0],
);
const mechanic = computed(() =>
  MECHANICS.find((m) => m.profiles.includes(profile.value.id))!,
);
const masterPoints = computed(() => {
  const { master } = profile.value;
  if (!master) return [];
  return MASTERS[master.name].map((name, i) => ({
    name,
    icon: atlasIcon(`${master.name.toLowerCase()}-${i + 1}`),
    taken: master.nodes.includes(name),
  }));
});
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
/** The farms the item suits, best first. */
const verdict = computed(() =>
  (["best", "ok"] as const)
    .map((grade) => ({
      grade,
      profiles: PROFILES.filter((p) => grades.value[p.id] === grade),
    }))
    .filter((line) => line.profiles.length),
);

const adjusting = shallowRef(false);

const tips = computed(() => t(`:tips.${profile.value.id}`).split("\n"));
const waystoneName = computed(
  () => `Waystone (Tier ${profile.value.waystone.tier})`,
);
const minimumsText = computed(() =>
  Object.entries(WAYSTONE_PROPS)
    .filter(([prop]) => minimums.value[prop as WaystoneProp])
    .map(([prop, label]) => `${label} ${minimums.value[prop as WaystoneProp]}%`)
    .join(", "),
);
const modLabel = (mod: Mod) => t(`:mod.${mod}`);
/** The modifiers a tablet must have, in words. */
const slotMods = (slot: TabletSlot) =>
  (slot.must ?? [])
    .map((group) => group.map(modLabel).join(t(":or")))
    .join(" + ");
/** Any tablet will do: shown as the plainest one. */
const iconOf = (name: string) => {
  const ref = name === "Tablet" ? "Irradiated Tablet" : name;
  const item = ITEM_BY_REF("ITEM", ref) ?? ITEM_BY_REF("UNIQUE", ref);
  return item?.[0].icon;
};

function setMinimum(prop: WaystoneProp, e: Event) {
  const value = Math.floor(Number((e.target as HTMLInputElement).value));
  props.config.minimums[profile.value.id] = {
    ...minimums.value,
    [prop]: value > 0 ? Math.min(value, 999) : 0,
  };
}

function setAtlasOption(passive: string, option: number) {
  const { id } = profile.value;
  props.config.atlas[id] = chooseOption(
    profile.value,
    props.config.atlas[id] ?? {},
    passive,
    option,
  );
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

<style lang="postcss" module>
.panel {
  @apply rounded border border-gray-700 px-2 py-1.5;
}
.row {
  @apply -mx-1 flex items-start rounded px-1 hover:bg-gray-800;
}
.find {
  @apply flex flex-1 items-start gap-2 py-1 text-left leading-tight;
}
.icon {
  @apply h-8 w-8 shrink-0 object-contain;
}
.detail {
  @apply block text-sm text-gray-400;
}
.side {
  @apply shrink-0 py-1 pl-2 text-sm text-gray-400 hover:text-gray-100;
}
</style>
