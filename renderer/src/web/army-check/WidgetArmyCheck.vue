<template>
  <Widget
    :config="config"
    move-handles="corners"
    :inline-edit="false"
    :removable="false"
  >
    <div
      class="widget-default-style relative flex flex-col gap-1.5 p-2 text-sm text-gray-100"
      style="width: 27rem"
    >
      <div class="flex items-center gap-2">
        <span class="truncate font-semibold">{{
          mode === "reserve" ? t(":reserve") : (battle?.name ?? t(":name"))
        }}</span>
        <span
          v-if="mode === 'battle' && mission && !loading"
          class="rounded bg-gray-700 px-1 text-xs text-gray-300"
          >{{ t(":fixed") }}</span
        >
        <button
          v-if="battle && !loading"
          type="button"
          class="ml-auto rounded bg-gray-700 px-2 text-xs hover:bg-gray-600"
          @click="mode = mode === 'reserve' ? 'battle' : 'reserve'"
        >
          {{
            mode === "reserve"
              ? t(":to_battle")
              : t(":reserve_button", { n: reserveList.length })
          }}
        </button>
        <CloseButton
          :class="{ 'ml-auto': !battle || loading }"
          @click="close"
        />
      </div>

      <WidgetLoading v-if="loading" class="py-10">{{
        t(":reading")
      }}</WidgetLoading>
      <div v-else-if="status" class="text-gray-400">{{ status }}</div>

      <ReservePanel
        v-if="mode === 'reserve' && !loading"
        :troops="reserveList"
        :unknown-tiles="unknownTiles"
        :images="images"
        :rank-up="rankUp"
        @name-tile="(i) => pick((id) => labelReserve(i, id))"
        @rank-up="rerankReserve"
        @recount="setReserve"
        @add="pick(addReserve)"
        @clear="config.reserve = {}"
      />

      <template v-if="mode === 'battle' && battle && !loading">
        <div class="flex gap-3 text-xs text-gray-300">
          <span
            >{{ t(":enemy_power") }}
            <b class="text-gray-100">{{ battle.enemyPower }}</b></span
          >
          <span v-if="battle.requiredPower !== null"
            >{{ t(":required") }}
            <b class="text-gray-100">{{ battle.requiredPower }}</b></span
          >
          <span
            v-if="checkedPower !== null"
            :class="
              checkedPower === battle.enemyPower
                ? 'text-green-400'
                : 'text-red-400'
            "
          >
            {{
              checkedPower === battle.enemyPower
                ? t(":power_ok")
                : t(":power_mismatch", { n: Math.round(checkedPower) })
            }}
          </span>
        </div>

        <EnemyGrid
          :cells="grid"
          :data="data"
          :images="images"
          :rank-up="rankUp"
          @set-troop="setTroop"
          @pick="(key) => pick((id) => label(key, id))"
          @recount="recount"
        />

        <div v-if="suggestError" class="text-red-400">{{ suggestError }}</div>
        <div v-if="computing" class="text-gray-400">{{ t(":computing") }}</div>
        <SuggestedArmy
          v-if="suggestion"
          :suggestion="suggestion"
          :images="images"
          :has-reserve="available !== null"
        />
      </template>

      <TroopPicker
        v-if="picking && data"
        :troops="data.troops"
        :images="images"
        @pick="onPick"
        @close="picking = null"
      />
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
import {
  computed,
  inject,
  nextTick,
  onUnmounted,
  shallowRef,
  watch,
} from "vue";
import CloseButton from "../overlay/CloseButton.vue";
import Widget from "../overlay/Widget.vue";
import WidgetLoading from "../overlay/WidgetLoading.vue";
import type { ArmyCheckWidget, WidgetManager } from "../overlay/interfaces";
import { useI18nNs } from "@/web/i18n";
import { MainProcess } from "@/web/background/IPC";
import { useLatestWorker } from "@/web/latest-worker";
import {
  loadConquerorsData,
  nextRank,
  recruitable,
  type ConquerorsData,
  type Mission,
  type Troop,
} from "./data";
import {
  distinctLabels,
  gridCells,
  parseBattleWindow,
  parseReserve,
  type BattleWindow,
  type CountCell,
} from "./parse";
import {
  addSample,
  artSamples,
  matchMission,
  missionStacks,
  nearestTroop,
} from "./identify";
import { CELLS, type GridCell } from "./enemy-cells";
import EnemyGrid from "./EnemyGrid.vue";
import { gridPower, type ArmyRequest, type Suggestion } from "./recommend";
import ReservePanel from "./ReservePanel.vue";
import SuggestedArmy from "./SuggestedArmy.vue";
import TroopPicker from "./TroopPicker.vue";
import { usePortraits } from "./usePortraits";

const props = defineProps<{ config: ArmyCheckWidget }>();
const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("army_check");

if (props.config.wmFlags[0] === "uninitialized") {
  props.config.anchor = { pos: "tl", x: 40, y: 15 };
  props.config.wmFlags = [];
}
props.config.hotkey ??= null;
props.config.margin ??= 1.25;
props.config.reserve ??= {};
props.config.portraits ??= [];

const data = shallowRef<ConquerorsData | null>(null);
const status = shallowRef<string>("");
loadConquerorsData().then(
  (d) => (data.value = d),
  (e) => (status.value = t(":data_error", { e: String(e) })),
);

/** what the last capture showed */
const mode = shallowRef<"battle" | "reserve">("battle");
const pressTime = shallowRef(0);
/** game window width / height of the last capture */
let aspect = 16 / 9;

const battle = shallowRef<BattleWindow | null>(null);
const mission = shallowRef<Mission | null>(null);
const cells = shallowRef<CountCell[]>([]);
/** user edits for this capture, by cell key: troop id ("" = none), count (0 = empty) */
const troopEdits = shallowRef<Map<string, string>>(new Map());
const countEdits = shallowRef<Map<string, number>>(new Map());

/** tiles of the last reserve read whose portrait was not recognised */
const unknownTiles = shallowRef<
  Array<{ count: number; feature: number[] | null }>
>([]);

const {
  images,
  settled: portraitsSettled,
  request: requestPortraits,
} = usePortraits();
/** what the troop picker will do with the troop picked; null when closed */
const picking = shallowRef<((troopId: string) => void) | null>(null);

const byId = computed(
  () => new Map((data.value?.troops ?? []).map((tr) => [tr.id, tr])),
);

/** the game's portraits, then the user's labels */
const samples = computed(() => [
  ...(data.value ? artSamples(data.value) : []),
  ...props.config.portraits,
]);
const recognise = (feature: number[] | null) =>
  nearestTroop(feature, samples.value)?.troop ?? null;

/** The 8 enemy cells: user edits, else the fixed mission, else what was read. */
const grid = computed<GridCell[]>(() => {
  if (!battle.value) return [];
  const fixed = mission.value ? missionStacks(mission.value, byId.value) : [];
  return CELLS.map(({ row, column, key }) => {
    const read = cells.value.find((c) => c.row === row && c.column === column);
    const known = fixed.find((s) => s.row === row && s.column === column);
    const id =
      troopEdits.value.get(key) ??
      known?.troop?.id ??
      (read ? recognise(read.feature) : null);
    const edited = countEdits.value.get(key);
    return {
      key,
      row,
      column,
      troop: (id && byId.value.get(id)) || null,
      count: edited ?? known?.count ?? read?.count ?? 0,
      votes: edited === undefined && !known && read ? read.votes : 3,
      feature: read?.feature ?? null,
    };
  });
});

const stacks = computed(() => grid.value.filter((c) => c.count > 0));

const checkedPower = computed(() =>
  stacks.value.length ? gridPower(stacks.value) : null,
);

/** troop id -> count read from the reserve; null when none was read */
const available = computed(() => {
  const entries = Object.entries(props.config.reserve);
  return entries.length ? new Map(entries) : null;
});

const pool = computed<Troop[]>(() => {
  const troops = data.value?.troops ?? [];
  const reserve = available.value;
  return reserve
    ? troops.filter((tr) => reserve.has(tr.id))
    : recruitable(troops);
});

const {
  result: suggestion,
  computing,
  error: suggestError,
  compute,
  clear,
} = useLatestWorker<ArmyRequest, Suggestion>(
  () =>
    new Worker(new URL("./suggest.worker.ts", import.meta.url), {
      type: "module",
    }),
);
/** null while no battle is shown: there is nothing to compute */
const request = computed<ArmyRequest | null>(() => {
  const b = battle.value;
  if (!b || !data.value || mode.value !== "battle") return null;
  return {
    enemies: stacks.value,
    enemyPower: b.enemyPower,
    requiredPower: b.requiredPower,
    margin: props.config.margin,
    pool: pool.value,
    available: available.value,
    siege: b.siege,
    advantages: data.value.advantages,
  };
});
watch(request, (r) => (r ? compute(r) : clear()));

/** Longest wait for a capture's counts, portraits and army before showing what is there. */
const LOADING_LIMIT_MS = 10_000;
/** A new capture is shown all at once: the counts, the portraits and the army. */
const loading = shallowRef(false);
const countsRead = shallowRef(false);
let loadingTimer: ReturnType<typeof setTimeout> | undefined;

function startLoading() {
  countsRead.value = false;
  loading.value = true;
  clearTimeout(loadingTimer);
  loadingTimer = setTimeout(stopLoading, LOADING_LIMIT_MS);
}
function stopLoading() {
  clearTimeout(loadingTimer);
  loading.value = false;
}
watch([countsRead, portraitsSettled, computing], () => {
  if (countsRead.value && portraitsSettled.value && !computing.value)
    stopLoading();
});

/** Ranks share the portrait: learn it as the Regular troop. */
function learn(troopId: string, feature: number[] | null) {
  const troop = byId.value.get(troopId);
  const regular =
    troop &&
    data.value?.troops.find(
      (t) => t.portrait === troop.portrait && t.rank === "Regular",
    );
  if (regular && feature)
    props.config.portraits = addSample(props.config.portraits, {
      troop: regular.id,
      feature,
    });
}

/** The arrow shows the rank, a click moves it up (Elite -> Regular). */
const rankUp = (troop: Troop | null | undefined) =>
  troop && data.value ? nextRank(data.value.troops, troop) : null;
function setTroop(key: string, troopId: string) {
  troopEdits.value = new Map(troopEdits.value).set(key, troopId);
}

function label(key: string, troopId: string) {
  setTroop(key, troopId);
  learn(troopId, grid.value.find((c) => c.key === key)?.feature ?? null);
}

function recount(key: string, count: number) {
  countEdits.value = new Map(countEdits.value).set(
    key,
    Number.isFinite(count) && count > 0 ? Math.round(count) : 0,
  );
}

const reserveList = computed(() =>
  Object.entries(props.config.reserve)
    .flatMap(([id, count]) => {
      const troop = byId.value.get(id);
      return troop ? [{ troop, count }] : [];
    })
    .sort((a, b) => a.troop.name.localeCompare(b.troop.name)),
);

function setReserve(troopId: string, count: number) {
  const { [troopId]: _, ...rest } = props.config.reserve;
  props.config.reserve =
    Number.isFinite(count) && count > 0
      ? { ...rest, [troopId]: Math.round(count) }
      : rest;
}

function rerankReserve(troop: Troop) {
  const next = rankUp(troop);
  if (!next) return;
  const count = props.config.reserve[troop.id];
  setReserve(troop.id, 0);
  setReserve(next.id, count);
}

function labelReserve(index: number, troopId: string) {
  if (!troopId) return;
  const tile = unknownTiles.value[index];
  learn(troopId, tile.feature);
  setReserve(troopId, tile.count);
  unknownTiles.value = unknownTiles.value.filter((_, i) => i !== index);
}

function addReserve(troopId: string) {
  if (troopId && !props.config.reserve[troopId]) setReserve(troopId, 1);
}

function pick(apply: (troopId: string) => void) {
  picking.value = apply;
}

function onPick(troopId: string) {
  const apply = picking.value;
  picking.value = null;
  apply?.(troopId);
}

/** The portrait names the Regular troop: keep the rank the user gave it in the reserve. */
function keepRank(troopId: string | null): string | null {
  const troop = troopId ? byId.value.get(troopId) : null;
  if (!troop) return troopId;
  const ranked = Object.keys(props.config.reserve).find((id) => {
    const t = byId.value.get(id);
    return (
      t &&
      t.id !== troop.id &&
      t.name === troop.name &&
      t.portrait === troop.portrait
    );
  });
  return ranked ?? troopId;
}

function close() {
  wm.hide(props.config.wmId);
  MainProcess.sendEvent({
    name: "OVERLAY->MAIN::focus-game",
    payload: undefined,
  });
}

const captureListener = MainProcess.onEvent(
  "MAIN->CLIENT::army-capture",
  (e) => {
    stopLoading();
    if (e.error) {
      battle.value = null;
      mode.value = "battle";
      status.value = t(":ocr_error", { e: e.error });
      wm.show(props.config.wmId);
      return;
    }
    const found = parseBattleWindow(e.lines, e.cursor, e.aspect);
    const reserve = found ? null : parseReserve(e.lines, e.aspect);
    if (!found && !reserve) {
      // A press away from a battle window or the reserve closes the widget.
      wm.hide(props.config.wmId);
      return;
    }
    status.value = "";
    startLoading();
    pressTime.value = e.pressTime;
    aspect = e.aspect;
    mode.value = found ? "battle" : "reserve";
    if (found) {
      battle.value = found;
      cells.value = [];
      troopEdits.value = new Map();
      countEdits.value = new Map();
      mission.value = null;
    } else {
      unknownTiles.value = [];
    }
    picking.value = null;
    wm.show(props.config.wmId);
    if (data.value) requestPortraits(data.value.troops);
    const area = (found ?? reserve)!;
    MainProcess.sendEvent({
      name: "CLIENT->MAIN::army-grid",
      payload: { pressTime: e.pressTime, zone: area.zone, unit: area.unit },
    });
  },
);

const gridListener = MainProcess.onEvent(
  "MAIN->CLIENT::army-grid",
  async (e) => {
    if (e.pressTime !== pressTime.value) return;
    let d: ConquerorsData;
    try {
      d = data.value ?? (await loadConquerorsData());
    } catch (err) {
      status.value = t(":data_error", { e: String(err) });
      stopLoading();
      return;
    }
    data.value = d;
    // Not asked for with the capture if the troops were not loaded yet.
    if (!portraitsSettled.value) requestPortraits(d.troops);
    const labels = distinctLabels(
      e.labels,
      (l) => recognise(l.feature) !== null,
    );
    status.value = e.error
      ? t(":ocr_error", { e: e.error })
      : labels.length
        ? ""
        : t(":no_counts");

    if (mode.value === "reserve") {
      const read = labels.map((l) => ({
        count: l.count!,
        feature: l.feature,
        troop: keepRank(recognise(l.feature)),
      }));
      const named = read.flatMap((r) =>
        r.troop ? [[r.troop, r.count] as const] : [],
      );
      if (named.length)
        props.config.reserve = {
          ...props.config.reserve,
          ...Object.fromEntries(named),
        };
      unknownTiles.value = read.filter((r) => !r.troop);
    } else if (battle.value) {
      cells.value = gridCells(battle.value, labels, aspect);
      mission.value = matchMission(cells.value, d.missions);
    }
    // The army is asked for on the next flush: `computing` is right after it.
    await nextTick();
    if (e.pressTime === pressTime.value) countsRead.value = true;
  },
);

onUnmounted(() => {
  captureListener.abort();
  gridListener.abort();
  clearTimeout(loadingTimer);
});
</script>
