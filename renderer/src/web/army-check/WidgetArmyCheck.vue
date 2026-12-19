<template>
  <Widget :config="config" move-handles="corners" :inline-edit="false">
    <div class="widget-default-style flex flex-col gap-1.5 p-2 text-sm text-gray-100" style="width: 27rem">
      <div class="flex items-center gap-2">
        <span class="truncate font-semibold">{{ battle?.name ?? t(":name") }}</span>
        <span v-if="mission" class="rounded bg-gray-700 px-1 text-xs text-gray-300">{{ t(":fixed") }}</span>
        <button type="button" class="ml-auto px-1 text-gray-400 hover:text-gray-100" @click="close">
          <i class="fas fa-times"></i>
        </button>
      </div>

      <div v-if="status" class="text-gray-400">{{ status }}</div>

      <template v-if="battle">
        <div class="flex gap-3 text-xs text-gray-300">
          <span>{{ t(":enemy_power") }} <b class="text-gray-100">{{ battle.enemyPower }}</b></span>
          <span v-if="battle.requiredPower !== null"
            >{{ t(":required") }} <b class="text-gray-100">{{ battle.requiredPower }}</b></span
          >
          <span v-if="checkedPower !== null" :class="checkedPower === battle.enemyPower ? 'text-green-400' : 'text-red-400'">
            {{ checkedPower === battle.enemyPower ? t(":power_ok") : t(":power_mismatch", { n: checkedPower }) }}
          </span>
        </div>

        <!-- Enemy grid: row II (back) above row I (front), as in game. -->
        <div v-for="row in ROWS" :key="row" class="grid grid-cols-[1.2rem_repeat(4,1fr)] gap-1">
          <span class="self-center text-xs text-gray-500">{{ row === "back" ? "II" : "I" }}</span>
          <div
            v-for="col in 4"
            :key="col"
            class="flex min-h-[2.6rem] flex-col rounded border px-1 py-0.5"
            :class="cellAt(row, col - 1) ? 'border-gray-600 bg-gray-800' : 'border-gray-800'"
          >
            <template v-if="cellAt(row, col - 1)">
              <input
                type="number"
                min="0"
                class="w-full rounded bg-transparent font-semibold"
                :class="cellAt(row, col - 1)!.votes > 1 ? '' : 'text-yellow-400'"
                :title="cellAt(row, col - 1)!.votes > 1 ? '' : t(':count_unsure')"
                :value="cellAt(row, col - 1)!.count"
                @change="recount(cellAt(row, col - 1)!.index, ($event.target as HTMLInputElement).valueAsNumber)"
              />
              <span v-if="mission" class="truncate text-xs text-gray-300" :title="cellAt(row, col - 1)!.troop?.name">{{
                cellAt(row, col - 1)!.troop?.name ?? "?"
              }}</span>
              <select
                v-else
                class="w-full truncate rounded bg-gray-900 text-xs"
                :class="cellAt(row, col - 1)!.troop ? 'text-gray-200' : 'text-yellow-400'"
                :value="cellAt(row, col - 1)!.troop?.id ?? ''"
                @mousedown.stop
                @change="label(cellAt(row, col - 1)!.index, ($event.target as HTMLSelectElement).value)"
              >
                <option value="">?</option>
                <option v-for="tr in troopChoices" :key="tr.id" :value="tr.id">{{ tr.label }}</option>
              </select>
            </template>
          </div>
        </div>

        <div v-if="suggestion" class="flex flex-col gap-1 border-t border-gray-700 pt-1">
          <div class="flex gap-2 text-xs text-gray-300">
            <span>{{ t(":target") }} <b class="text-gray-100">{{ suggestion.targetPower }}</b></span>
            <span class="text-gray-500">({{ t(":margin", { m: config.margin }) }})</span>
            <span v-if="suggestion.unknownShare > 0" class="text-yellow-400">{{
              t(":unknown_share", { p: Math.round(suggestion.unknownShare * 100) })
            }}</span>
          </div>
          <div v-for="part in suggestionRows" :key="part.key">
            <div class="text-xs text-gray-500">{{ t(part.key) }}</div>
            <div v-for="p in part.picks" :key="p.troop.id" class="flex items-baseline gap-1.5">
              <span class="w-10 shrink-0 text-right font-semibold">{{ p.count }}</span>
              <span class="shrink-0" :title="p.troop.description">{{ p.troop.name }}</span>
              <span class="shrink-0 text-xs text-gray-500">{{ p.troop.power }}</span>
              <span class="truncate text-xs" :title="reasonText(p.reasons)">
                <span
                  v-for="r in p.reasons.slice(0, 3)"
                  :key="r.code + (r.value ?? '')"
                  class="mr-1"
                  :class="NEGATIVE.has(r.code) ? 'text-red-400' : 'text-green-400'"
                  >{{ t(`:reason.${r.code}`, { v: r.value ?? "" }) }}</span
                >
              </span>
            </div>
          </div>
          <div class="text-xs text-gray-500">{{ t(":heuristic") }}</div>
        </div>
      </template>
    </div>
  </Widget>
</template>

<script lang="ts">
import type { WidgetSpec } from "../overlay/interfaces";

export default {
  widget: {
    type: "army-check",
    instances: "single",
    trNameKey: "army_check.name",
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef } from "vue";
import Widget from "../overlay/Widget.vue";
import type { ArmyCheckWidget, WidgetManager } from "../overlay/interfaces";
import { useI18nNs } from "@/web/i18n";
import { MainProcess } from "@/web/background/IPC";
import { loadConquerorsData, recruitable, type ConquerorsData, type Mission, type Troop } from "./data";
import { gridCells, parseBattleWindow, type BattleWindow, type CountCell } from "./parse";
import { addSample, matchMission, missionStacks, nearestTroop } from "./identify";
import { gridPower, suggestArmy, type EnemyStack, type Reason } from "./recommend";

const ROWS = ["back", "front"] as const;
const NEGATIVE = new Set(["resisted", "countered", "blocked"]);

const props = defineProps<{ config: ArmyCheckWidget }>();
const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("army_check");

if (props.config.wmFlags[0] === "uninitialized") {
  props.config.anchor = { pos: "tl", x: 40, y: 15 };
  props.config.wmFlags = [];
}
props.config.hotkey ??= null;
props.config.margin ??= 1.25;
props.config.owned ??= [];
props.config.portraits ??= [];

const data = shallowRef<ConquerorsData | null>(null);
const status = shallowRef<string>("");
loadConquerorsData().then(
  (d) => (data.value = d),
  (e) => (status.value = t(":data_error", { e: String(e) })),
);

const battle = shallowRef<BattleWindow | null>(null);
const mission = shallowRef<Mission | null>(null);
const pressTime = shallowRef(0);
const cells = shallowRef<CountCell[]>([]);
/** game window width / height of the last capture */
let aspect = 16 / 9;
/** user labels for this capture, by cell index */
const overrides = shallowRef<Map<number, string>>(new Map());
/** user-corrected counts for this capture, by cell index */
const counts = shallowRef<Map<number, number>>(new Map());

const byId = computed(() => new Map((data.value?.troops ?? []).map((tr) => [tr.id, tr])));

const troopChoices = computed(() =>
  (data.value?.troops ?? [])
    .map((tr) => ({ id: tr.id, label: tr.rank === "Regular" ? tr.name : `${tr.name} (${tr.rank})` }))
    .sort((a, b) => a.label.localeCompare(b.label)),
);

const stacks = computed<Array<EnemyStack & { index: number; votes: number }>>(() => {
  const b = battle.value;
  if (!b) return [];
  if (mission.value) {
    return missionStacks(cells.value, mission.value, byId.value).map((s, index) => ({ ...s, votes: 3, index }));
  }
  return cells.value.map((c, index) => {
    const id = overrides.value.get(index) ?? nearestTroop(c.feature, props.config.portraits)?.troop;
    return {
      troop: (id && byId.value.get(id)) || null,
      count: counts.value.get(index) ?? c.count,
      votes: counts.value.has(index) ? 3 : c.votes,
      row: c.row,
      column: c.column,
      index,
    };
  });
});

function cellAt(row: "front" | "back", column: number) {
  return stacks.value.find((s) => s.row === row && s.column === column) ?? null;
}

const checkedPower = computed(() => (stacks.value.length ? gridPower(stacks.value) : null));

const pool = computed<Troop[]>(() => {
  const all = recruitable(data.value?.troops ?? []);
  if (!props.config.owned.length) return all;
  const owned = new Set(props.config.owned);
  return all.filter((tr) => owned.has(tr.id));
});

const suggestion = computed(() => {
  const b = battle.value;
  if (!b || !data.value) return null;
  return suggestArmy({
    enemies: stacks.value,
    enemyPower: b.enemyPower,
    requiredPower: b.requiredPower,
    margin: props.config.margin,
    pool: pool.value,
  });
});

const suggestionRows = computed(() =>
  suggestion.value
    ? [
        { key: ":front", picks: suggestion.value.front },
        { key: ":back", picks: suggestion.value.back },
      ]
    : [],
);

function reasonText(reasons: Reason[]) {
  return reasons.map((r) => t(`:reason.${r.code}`, { v: r.value ?? "" })).join(", ");
}

function label(index: number, troopId: string) {
  const next = new Map(overrides.value);
  if (troopId) next.set(index, troopId);
  else next.delete(index);
  overrides.value = next;
  const feature = cells.value[index]?.feature;
  if (troopId && feature) {
    props.config.portraits = addSample(props.config.portraits, { troop: troopId, feature });
  }
}

function recount(index: number, count: number) {
  const next = new Map(counts.value);
  if (Number.isFinite(count) && count > 0) next.set(index, Math.round(count));
  else next.delete(index);
  counts.value = next;
}

function close() {
  wm.hide(props.config.wmId);
  MainProcess.sendEvent({ name: "OVERLAY->MAIN::focus-game", payload: undefined });
}

const captureListener = MainProcess.onEvent("MAIN->CLIENT::army-capture", (e) => {
  if (e.error) {
    battle.value = null;
    status.value = t(":ocr_error", { e: e.error });
    wm.show(props.config.wmId);
    return;
  }
  const found = parseBattleWindow(e.lines, e.cursor, e.aspect);
  if (!found) {
    // A press away from any battle window closes the widget.
    wm.hide(props.config.wmId);
    return;
  }
  status.value = t(":reading");
  battle.value = found;
  pressTime.value = e.pressTime;
  aspect = e.aspect;
  cells.value = [];
  overrides.value = new Map();
  counts.value = new Map();
  mission.value = null;
  wm.show(props.config.wmId);
  MainProcess.sendEvent({
    name: "CLIENT->MAIN::army-grid",
    payload: { pressTime: e.pressTime, zone: found.zone, unit: found.unit },
  });
});

const gridListener = MainProcess.onEvent("MAIN->CLIENT::army-grid", (e) => {
  const b = battle.value;
  if (e.pressTime !== pressTime.value || !b) return;
  cells.value = gridCells(b, e.labels, aspect);
  status.value = e.error
    ? t(":ocr_error", { e: e.error })
    : !cells.value.length
      ? t(":no_counts")
      : data.value
        ? ""
        : t(":loading");
  mission.value = data.value ? matchMission(cells.value, data.value.missions) : null;
  // A fixed battle names every troop: keep their portraits for endgame.
  if (mission.value) {
    let portraits = props.config.portraits;
    stacks.value.forEach((s) => {
      const feature = cells.value[s.index]?.feature;
      if (s.troop && feature) portraits = addSample(portraits, { troop: s.troop.id, feature });
    });
    if (portraits !== props.config.portraits) props.config.portraits = portraits;
  }
});

onUnmounted(() => {
  captureListener.abort();
  gridListener.abort();
});
</script>
