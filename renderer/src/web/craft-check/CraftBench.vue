<template>
  <div class="flex gap-3">
    <div class="flex flex-1 flex-col gap-1.5" style="min-width: 0">
      <CraftItem
        :ds="ds"
        :item="item"
        :fresh="fresh"
        :pickable="pickable"
        :chosen="chosen"
        @choose="chosen = $event"
      />

      <!-- What is waiting to be revealed. -->
      <button
        v-if="unrevealed && !well"
        type="button"
        class="rounded bg-green-900 px-2 hover:bg-green-800"
        @click="openWell(unrevealed)"
      >
        {{ t(":reveal") }}
      </button>
      <div v-if="well" class="rounded border border-green-800 p-1">
        <button
          v-for="mod in well.choices"
          :key="mod.id"
          type="button"
          class="flex w-full items-baseline gap-1.5 rounded px-1 text-left text-green-400 hover:bg-gray-700"
          @click="reveal(mod)"
        >
          <!-- The game doesn't show it here: "T2/8" is the second best of eight. -->
          <span class="w-9 shrink-0 text-xs text-gray-400">{{
            tierOf(mod)
          }}</span>
          <span class="min-w-0 flex-1">{{ mod.x.replace(/\n/g, " / ") }}</span>
          <span class="shrink-0 text-xs text-gray-500">ilvl {{ mod.l }}</span>
        </button>
        <button
          v-if="!well.rerolled"
          type="button"
          class="flex items-center gap-1 px-1 text-xs text-gray-400 hover:text-gray-100"
          @click="openWell(well.mod, true)"
        >
          <CurrencyIcon
            :name="ECHOES"
            :feed-icon="iconOf(ECHOES)"
            class="h-4 w-4"
          />
          {{ t(":reroll") }}
        </button>
      </div>
      <button
        v-if="hasMarks"
        type="button"
        class="rounded bg-red-900 px-2 hover:bg-red-800"
        @click="reforge()"
      >
        {{ t(":reforge") }}
      </button>

      <!-- Currencies -->
      <div class="flex flex-wrap gap-0.5">
        <button
          v-for="g in groups"
          :key="g"
          type="button"
          class="rounded border px-1.5 text-xs"
          :class="
            group === g
              ? 'border-blue-400 bg-gray-700'
              : 'border-gray-700 hover:bg-gray-800'
          "
          @click="group = g"
        >
          {{ t(`:group.${g}`) }}
        </button>
      </div>
      <div
        class="flex flex-wrap gap-0.5 overflow-y-auto"
        style="max-height: 9.5rem"
      >
        <button
          v-for="a in shown"
          :key="a.name"
          type="button"
          class="h-9 w-9 rounded border p-0.5"
          :class="[
            action === a
              ? 'border-blue-400 bg-gray-700'
              : 'border-gray-700 hover:bg-gray-800',
            { 'opacity-30': !isUsable(a) },
          ]"
          @click="select(a)"
        >
          <CurrencyIcon
            :name="a.name"
            :feed-icon="iconOf(a.name)"
            class="h-full w-full"
          >
            <CraftLimits :ds="ds" :item="item" :action="a" />
          </CurrencyIcon>
        </button>
      </div>
      <div v-if="action.omens.length" class="flex flex-wrap gap-0.5">
        <button
          v-for="omen in action.omens"
          :key="omen"
          type="button"
          class="h-8 w-8 rounded border p-0.5"
          :class="
            omens.has(omen)
              ? 'border-yellow-400 bg-gray-700'
              : 'border-gray-700 hover:bg-gray-800'
          "
          @click="toggleOmen(omen)"
        >
          <CurrencyIcon
            :name="omen"
            :feed-icon="iconOf(omen)"
            class="h-full w-full"
          />
        </button>
      </div>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="rounded bg-blue-800 px-3 font-semibold hover:bg-blue-700 disabled:opacity-40"
          :disabled="!!outcome.blocked"
          @click="use(action, omens, chosen)"
        >
          {{ t(":use") }}
        </button>
        <span class="min-w-0 truncate" :title="action.name">{{
          itemByPriceName(action.name).name
        }}</span>
        <CraftCost
          class="ml-auto"
          :names="[action.name, ...omens]"
          :prices="prices"
        />
      </div>
      <div v-if="outcome.blocked" class="text-xs text-yellow-500">
        {{ t(`:blocked.${outcome.blocked.key}`, outcome.blocked.params ?? {}) }}
      </div>

      <!-- History -->
      <div
        class="mt-auto flex items-center gap-1 border-t border-gray-700 pt-1 text-xs"
      >
        <button
          type="button"
          :class="SMALL"
          :disabled="steps.length < 2"
          @click="undo()"
        >
          {{ t(":undo") }}
        </button>
        <button type="button" :class="SMALL" @click="reset()">
          {{ t(":reset") }}
        </button>
        <button type="button" :class="SMALL" @click="startWhite()">
          {{ t(":white") }}
        </button>
        <label class="flex items-center gap-1 text-gray-400">
          {{ t(":seed") }}
          <input
            v-model.number="seed"
            type="number"
            class="w-10 rounded bg-gray-800 px-1"
            @mousedown.stop
          />
        </label>
        <span class="ml-auto text-gray-400">{{ t(":spent") }}</span>
        <CraftCost :names="used" :prices="prices" />
      </div>
    </div>

    <div class="flex flex-1 flex-col gap-1.5" style="min-width: 0">
      <CraftMods
        :ds="ds"
        :item="item"
        :outcome="outcome"
        :targets="targets"
        :all="allMods"
        :icon-of="iconOf"
        @all="allMods = $event"
        @target="targets = toggleTarget(targets, $event)"
      />
      <CraftPlan
        :ds="ds"
        :item="item"
        :actions="actions"
        :targets="targets"
        :prices="prices"
        @target="targets = toggleTarget(targets, $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { useI18nNs } from "@/web/i18n";
import { itemByPriceName } from "@/web/market-prices/item-lookup";
import CraftCost from "./CraftCost.vue";
import CraftItem from "./CraftItem.vue";
import CraftLimits from "./CraftLimits.vue";
import CraftMods from "./CraftMods.vue";
import CraftPlan from "./CraftPlan.vue";
import CurrencyIcon from "./CurrencyIcon.vue";
import {
  ECHOES,
  GROUPS,
  LORDS,
  buildActions,
  type Action,
} from "./engine/actions";
import type { Dataset, Item, ItemMod, ModDef } from "./engine/types";
import { useCurrencyPrices } from "./prices";
import { useCraftSession } from "./session";
import { toggleTarget } from "./targets";
import { modTiers } from "./tiers";

const SMALL =
  "whitespace-nowrap rounded bg-gray-700 px-1.5 hover:bg-gray-600 disabled:opacity-40";

const props = defineProps<{ ds: Dataset; start: Item }>();
const emit = defineEmits<{ (e: "item", item: Item): void }>();
const { t } = useI18nNs("craft_check");
const prices = useCurrencyPrices();
const { iconOf } = prices;

const session = useCraftSession(props.ds);
const { steps, used, well, seed, fresh, startWhite, reset, undo, use } =
  session;
const { reforge, openWell, reveal } = session;
session.start(props.start);
const item = computed(() => session.item.value!);

const actions = buildActions(props.ds).filter((a) =>
  a.fits(props.start.baseDef.k),
);
const groups = GROUPS.filter((g) => actions.some((a) => a.group === g));

const isUsable = (a: Action) => {
  const { blocked } = a.run(item.value);
  return !blocked || blocked.key === "pick_mod";
};
const action = shallowRef(actions.find(isUsable) ?? actions[0]);
const group = shallowRef(action.value.group);
const shown = computed(() => actions.filter((a) => a.group === group.value));
const omens = shallowRef<ReadonlySet<string>>(new Set());
const chosen = shallowRef<ItemMod | null>(null);
const targets = shallowRef<ModDef[]>([]);
/** Until a currency is picked, the list shows everything the base can get. */
const allMods = shallowRef(true);

const pickable = computed(() => action.value.choices?.(item.value) ?? []);
const outcome = computed(() =>
  action.value.run(item.value, omens.value, chosen.value),
);
const unrevealed = computed(() =>
  item.value.mods.find((m) => m.source?.type === "bone"),
);
const hasMarks = computed(() =>
  item.value.mods.some((m) => m.source && m.source.type !== "bone"),
);

const tiers = computed(() => modTiers(props.ds, item.value));
function tierOf(mod: ModDef): string {
  const tier = tiers.value.get(mod);
  return tier ? `T${tier.tier}/${tier.of}` : "";
}

watch(item, (now) => {
  chosen.value = null;
  emit("item", now);
});

function select(a: Action) {
  action.value = a;
  omens.value = new Set();
  chosen.value = null;
  allMods.value = false;
}

/** One omen per side and one lord at a time: the game uses a single one of each. */
function toggleOmen(omen: string) {
  const next = new Set(omens.value);
  if (!next.delete(omen)) {
    const kind = omenKind(omen);
    for (const other of next)
      if (kind && omenKind(other) === kind) next.delete(other);
    next.add(omen);
  }
  omens.value = next;
}
function omenKind(omen: string): string | null {
  if (/Sinistral|Dextral/.test(omen)) return "side";
  return LORDS.some(([, name]) => name === omen) ? "lord" : null;
}
</script>
