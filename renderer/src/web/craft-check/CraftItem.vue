<template>
  <div class="flex flex-col gap-1">
    <div
      v-for="side in SIDES"
      :key="side.id"
      class="border-l-2 pl-1.5"
      :class="side.edge"
    >
      <div class="text-xs font-semibold" :class="side.text">
        {{
          t(side.label, { used: room[side.id].used, max: room[side.id].max })
        }}
      </div>
      <button
        v-for="(mod, i) in sideMods(side.id)"
        :key="i"
        type="button"
        class="flex w-full items-baseline gap-1.5 rounded border px-1 text-left"
        :class="[
          mod === chosen
            ? 'border-yellow-400 bg-gray-700'
            : pickable.includes(mod)
              ? 'border-yellow-700 hover:bg-gray-700'
              : 'cursor-default border-transparent',
          { 'bg-gray-800': fresh.includes(mod) },
        ]"
        :disabled="!pickable.includes(mod)"
        @click="emit('choose', mod)"
      >
        <span class="w-6 shrink-0 text-xs text-gray-500">{{
          tierOf(mod)
        }}</span>
        <span :class="colorOf(mod)">{{ textOf(mod) }}</span>
      </button>
    </div>
    <div v-for="line in item.enchants" :key="line" class="text-cyan-300">
      {{ plain(line) }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import { affixes, families, slots } from "./engine/engine";
import { SIDES } from "./sides";
import type { Affix, Dataset, Item, ItemMod } from "./engine/types";

const props = defineProps<{
  ds: Dataset;
  item: Item;
  /** Mods the last step brought. */
  fresh: ItemMod[];
  /** Mods the selected currency can be used on. */
  pickable: ItemMod[];
  chosen: ItemMod | null;
}>();
const emit = defineEmits<{ (e: "choose", mod: ItemMod): void }>();
const { t } = useI18nNs("craft_check");

const room = computed(() => slots(props.item));
const sideMods = (side: Affix) =>
  affixes(props.item).filter((m) => m.affix === side);

const tiers = computed(
  () =>
    new Map(
      families(props.ds, props.item).flatMap((f) =>
        f.tiers.map((tier) => [tier.mod, tier.tier] as const),
      ),
    ),
);
function tierOf(mod: ItemMod): string {
  const tier = mod.def && tiers.value.get(mod.def);
  return tier ? `T${tier}` : "";
}

/** Without the ranges: "84(80-89)" -> "84". */
const plain = (line: string) => line.replace(/\(-?[\d.]+--?[\d.]+\)/g, "");
const textOf = (mod: ItemMod) =>
  mod.source
    ? t(`:pending.${mod.source.type}`)
    : mod.lines.map(plain).join(" / ");

function colorOf(mod: ItemMod): string {
  if (mod.pending) return "italic text-gray-400";
  if (mod.fractured) return "text-yellow-300";
  if (mod.desecrated) return "text-green-400";
  if (mod.def?.id.startsWith("Conquerors")) return "text-red-400";
  if (mod.crafted) return "text-pink-300";
  return "text-indigo-300";
}
</script>
