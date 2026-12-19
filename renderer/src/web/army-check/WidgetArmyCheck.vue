<template>
  <Widget :config="config" move-handles="corners" :inline-edit="false">
    <div class="widget-default-style flex flex-col gap-1.5 p-2 text-sm text-gray-100" style="width: 27rem">
      <div class="flex items-center gap-2">
        <span class="truncate font-semibold">{{
          mode === "reserve" ? t(":reserve") : (battle?.name ?? t(":name"))
        }}</span>
        <span v-if="mode === 'battle' && mission" class="rounded bg-gray-700 px-1 text-xs text-gray-300">{{
          t(":fixed")
        }}</span>
        <button type="button" class="ml-auto px-1 text-gray-400 hover:text-gray-100" @click="close">
          <i class="fas fa-times"></i>
        </button>
      </div>

      <div v-if="status" class="text-gray-400">{{ status }}</div>

      <!-- Reserve panel: what this capture read, merged into the saved reserve. -->
      <template v-if="mode === 'reserve'">
        <div class="grid grid-cols-2 gap-x-3">
          <div v-for="(tile, i) in reserveTiles" :key="i" class="flex items-baseline gap-1.5">
            <span class="w-10 shrink-0 text-right font-semibold" :class="tile.votes > 1 ? '' : 'text-yellow-400'">{{
              tile.count
            }}</span>
            <template v-if="tile.troop">
              <span class="truncate">{{ byId.get(tile.troop)?.name }}</span>
              <button
                v-if="rankUp(byId.get(tile.troop))"
                type="button"
                class="shrink-0 px-0.5 text-xs"
                :class="RANK_CLASS[byId.get(tile.troop)!.rank] ?? 'text-gray-500'"
                :title="t(':rank_up')"
                @click="rerankReserve(i)"
              >
                {{ rankMark(byId.get(tile.troop)!) }}
              </button>
            </template>
            <select
              v-else
              class="w-full truncate rounded bg-gray-900 text-xs text-yellow-400"
              value=""
              @mousedown.stop
              @change="labelReserve(i, ($event.target as HTMLSelectElement).value)"
            >
              <option value="">?</option>
              <option v-for="tr in troopChoices" :key="tr.id" :value="tr.id">{{ tr.label }}</option>
            </select>
          </div>
        </div>
        <div class="flex items-center gap-2 border-t border-gray-700 pt-1 text-xs text-gray-400">
          <span>{{ t(":reserve_total", { n: Object.keys(config.reserve).length }) }}</span>
          <button type="button" class="ml-auto rounded bg-gray-700 px-2 hover:bg-gray-600" @click="config.reserve = {}">
            {{ t(":reserve_clear") }}
          </button>
        </div>
        <div class="text-xs text-gray-500">{{ t(":reserve_scroll") }}</div>
      </template>

      <template v-if="mode === 'battle' && battle">
        <div class="flex gap-3 text-xs text-gray-300">
          <span>{{ t(":enemy_power") }} <b class="text-gray-100">{{ battle.enemyPower }}</b></span>
          <span v-if="battle.requiredPower !== null"
            >{{ t(":required") }} <b class="text-gray-100">{{ battle.requiredPower }}</b></span
          >
          <span v-if="checkedPower !== null" :class="checkedPower === battle.enemyPower ? 'text-green-400' : 'text-red-400'">
            {{ checkedPower === battle.enemyPower ? t(":power_ok") : t(":power_mismatch", { n: Math.round(checkedPower) }) }}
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
              <div v-else class="flex items-center gap-0.5">
                <select
                  class="w-full min-w-0 truncate rounded bg-gray-900 text-xs"
                  :class="cellAt(row, col - 1)!.troop ? 'text-gray-200' : 'text-yellow-400'"
                  :value="cellAt(row, col - 1)!.troop?.id ?? ''"
                  @mousedown.stop
                  @change="label(cellAt(row, col - 1)!.index, ($event.target as HTMLSelectElement).value)"
                >
                  <option value="">?</option>
                  <option v-for="tr in troopChoices" :key="tr.id" :value="tr.id">{{ tr.label }}</option>
                </select>
                <button
                  v-if="rankUp(cellAt(row, col - 1)!.troop)"
                  type="button"
                  class="shrink-0 px-0.5 text-xs"
                  :class="RANK_CLASS[cellAt(row, col - 1)!.troop!.rank] ?? 'text-gray-500'"
                  :title="t(':rank_up')"
                  @click="setTroop(cellAt(row, col - 1)!.index, rankUp(cellAt(row, col - 1)!.troop)!.id)"
                >
                  {{ rankMark(cellAt(row, col - 1)!.troop!) }}
                </button>
              </div>
            </template>
          </div>
        </div>

        <div v-if="suggestion" class="flex flex-col gap-1 border-t border-gray-700 pt-1">
          <div class="flex flex-wrap gap-x-2 text-xs text-gray-300">
            <span>{{ t(":target") }} <b class="text-gray-100">{{ suggestion.targetPower }}</b></span>
            <span class="text-gray-500">({{ t(":margin", { m: config.margin }) }})</span>
            <span v-if="suggestion.power < suggestion.targetPower" class="text-red-400">{{
              t(":short", { n: Math.round(suggestion.power) })
            }}</span>
            <span v-if="suggestion.unknownShare > 0" class="text-yellow-400">{{
              t(":unknown_share", { p: Math.round(suggestion.unknownShare * 100) })
            }}</span>
          </div>
          <div v-for="part in suggestionRows" :key="part.key">
            <div class="text-xs text-gray-500">{{ t(part.key) }}</div>
            <div v-for="p in part.picks" :key="p.troop.id" class="flex items-baseline gap-1.5">
              <span class="w-10 shrink-0 text-right font-semibold">{{ p.count }}</span>
              <span class="shrink-0" :title="p.troop.description">{{ p.troop.name }}</span>
              <span v-if="p.troop.rank !== 'Regular'" class="shrink-0 text-xs" :class="RANK_CLASS[p.troop.rank]">{{
                rankMark(p.troop)
              }}</span>
              <span class="shrink-0 text-xs text-gray-500">{{ armyPower(p.troop) }}</span>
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
          <div v-if="!available" class="text-xs text-yellow-400">{{ t(":no_reserve") }}</div>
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
import {
  armyPower,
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
  type GridLabel,
} from "./parse";
import { addSample, artSamples, matchMission, missionStacks, nearestTroop } from "./identify";
import { gridPower, suggestArmy, type EnemyStack, type Reason } from "./recommend";

const ROWS = ["back", "front"] as const;
const RANK_CLASS: Record<string, string> = { Veteran: "text-sky-400", Elite: "text-orange-300" };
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
/** user labels for this capture, by cell index */
const overrides = shallowRef<Map<number, string>>(new Map());
/** user-corrected counts for this capture, by cell index */
const counts = shallowRef<Map<number, number>>(new Map());

interface ReserveTile extends GridLabel {
  count: number;
  troop: string | null;
}
const reserveTiles = shallowRef<ReserveTile[]>([]);

const byId = computed(() => new Map((data.value?.troops ?? []).map((tr) => [tr.id, tr])));

/** the game's portraits, then the user's labels */
const samples = computed(() => [...(data.value ? artSamples(data.value) : []), ...props.config.portraits]);
const recognise = (feature: number[] | null) => nearestTroop(feature, samples.value)?.troop ?? null;

const troopChoices = computed(() =>
  (data.value?.troops ?? [])
    .map((tr) => ({ id: tr.id, label: tr.rank === "Regular" ? tr.name : `${tr.name} (${tr.rank})` }))
    .sort((a, b) => a.label.localeCompare(b.label)),
);

const stacks = computed<Array<EnemyStack & { index: number; votes: number }>>(() => {
  if (!battle.value) return [];
  if (mission.value) {
    return missionStacks(cells.value, mission.value, byId.value).map((s, index) => ({ ...s, votes: 3, index }));
  }
  return cells.value.map((c, index) => {
    const id = overrides.value.get(index) ?? recognise(c.feature);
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

/** troop id -> count read from the reserve; null when none was read */
const available = computed(() => {
  const entries = Object.entries(props.config.reserve);
  return entries.length ? new Map(entries) : null;
});

const pool = computed<Troop[]>(() => {
  const troops = data.value?.troops ?? [];
  const reserve = available.value;
  return reserve ? troops.filter((tr) => reserve.has(tr.id)) : recruitable(troops);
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
    available: available.value,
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

function learn(troopId: string, feature: number[] | null) {
  if (feature) props.config.portraits = addSample(props.config.portraits, { troop: troopId, feature });
}

/** Ranks share the portrait: the arrow shows the rank, a click moves it up (Elite -> Regular). */
const rankUp = (troop: Troop | null | undefined) => (troop && data.value ? nextRank(data.value.troops, troop) : null);
const rankMark = (troop: Troop) => (troop.rank === "Regular" ? "▲" : `▲${troop.rank[0]}`);

function setTroop(index: number, troopId: string) {
  const next = new Map(overrides.value);
  if (troopId) next.set(index, troopId);
  else next.delete(index);
  overrides.value = next;
}

function label(index: number, troopId: string) {
  setTroop(index, troopId);
  // Learn the portrait as the Regular troop: ranks share it.
  const troop = byId.value.get(troopId);
  const regular = troop && data.value?.troops.find((t) => t.portrait === troop.portrait && t.rank === "Regular");
  if (regular) learn(regular.id, cells.value[index]?.feature ?? null);
}

function recount(index: number, count: number) {
  const next = new Map(counts.value);
  if (Number.isFinite(count) && count > 0) next.set(index, Math.round(count));
  else next.delete(index);
  counts.value = next;
}

function addToReserve(tiles: Array<{ troop: string | null; count: number }>) {
  const read = tiles.filter((tile) => tile.troop !== null).map((tile) => [tile.troop!, tile.count]);
  if (read.length) props.config.reserve = { ...props.config.reserve, ...Object.fromEntries(read) };
}

function setReserveTroop(index: number, troopId: string) {
  const tile = reserveTiles.value[index];
  if (tile.troop) {
    const { [tile.troop]: _, ...rest } = props.config.reserve;
    props.config.reserve = rest;
  }
  reserveTiles.value = reserveTiles.value.map((x, i) => (i === index ? { ...x, troop: troopId } : x));
  addToReserve([{ troop: troopId, count: tile.count }]);
}

function labelReserve(index: number, troopId: string) {
  if (!troopId) return;
  const troop = byId.value.get(troopId);
  const regular = troop && data.value?.troops.find((t) => t.portrait === troop.portrait && t.rank === "Regular");
  if (regular) learn(regular.id, reserveTiles.value[index].feature);
  setReserveTroop(index, troopId);
}

/** The portrait names the Regular troop: keep the rank the user gave it in the reserve. */
function keepRank(troopId: string | null): string | null {
  const troop = troopId ? byId.value.get(troopId) : null;
  if (!troop) return troopId;
  const ranked = Object.keys(props.config.reserve).find((id) => {
    const t = byId.value.get(id);
    return t && t.id !== troop.id && t.name === troop.name && t.portrait === troop.portrait;
  });
  return ranked ?? troopId;
}

function rerankReserve(index: number) {
  const troop = byId.value.get(reserveTiles.value[index].troop ?? "");
  const next = rankUp(troop);
  if (next) setReserveTroop(index, next.id);
}

function close() {
  wm.hide(props.config.wmId);
  MainProcess.sendEvent({ name: "OVERLAY->MAIN::focus-game", payload: undefined });
}

const captureListener = MainProcess.onEvent("MAIN->CLIENT::army-capture", (e) => {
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
  status.value = t(":reading");
  pressTime.value = e.pressTime;
  aspect = e.aspect;
  mode.value = found ? "battle" : "reserve";
  if (found) {
    battle.value = found;
    cells.value = [];
    overrides.value = new Map();
    counts.value = new Map();
    mission.value = null;
  } else {
    reserveTiles.value = [];
  }
  wm.show(props.config.wmId);
  const area = (found ?? reserve)!;
  MainProcess.sendEvent({
    name: "CLIENT->MAIN::army-grid",
    payload: { pressTime: e.pressTime, zone: area.zone, unit: area.unit },
  });
});

const gridListener = MainProcess.onEvent("MAIN->CLIENT::army-grid", async (e) => {
  if (e.pressTime !== pressTime.value) return;
  let d: ConquerorsData;
  try {
    d = data.value ?? (await loadConquerorsData());
  } catch (err) {
    status.value = t(":data_error", { e: String(err) });
    return;
  }
  data.value = d;
  const labels = distinctLabels(e.labels, (l) => recognise(l.feature) !== null);
  status.value = e.error ? t(":ocr_error", { e: e.error }) : labels.length ? "" : t(":no_counts");

  if (mode.value === "reserve") {
    reserveTiles.value = labels.map((l) => ({ ...l, count: l.count!, troop: keepRank(recognise(l.feature)) }));
    addToReserve(reserveTiles.value);
    return;
  }

  const b = battle.value;
  if (!b) return;
  cells.value = gridCells(b, labels, aspect);
  mission.value = matchMission(cells.value, d.missions);
});

onUnmounted(() => {
  captureListener.abort();
  gridListener.abort();
});
</script>
