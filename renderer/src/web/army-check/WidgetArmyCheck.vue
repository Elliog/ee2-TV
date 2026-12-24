<template>
  <Widget :config="config" move-handles="corners" :inline-edit="false">
    <div
      class="widget-default-style relative flex flex-col gap-1.5 p-2 text-sm text-gray-100"
      style="width: 27rem"
    >
      <div class="flex items-center gap-2">
        <span class="truncate font-semibold">{{
          mode === "reserve" ? t(":reserve") : (battle?.name ?? t(":name"))
        }}</span>
        <span
          v-if="mode === 'battle' && mission"
          class="rounded bg-gray-700 px-1 text-xs text-gray-300"
          >{{ t(":fixed") }}</span
        >
        <button
          v-if="battle"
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
        <button
          type="button"
          class="px-1 text-gray-400 hover:text-gray-100"
          :class="{ 'ml-auto': !battle }"
          @click="close"
        >
          <i class="fas fa-times"></i>
        </button>
      </div>

      <div v-if="status" class="text-gray-400">{{ status }}</div>

      <!-- Saved reserve, editable; tiles the last read could not name first. -->
      <template v-if="mode === 'reserve'">
        <div class="grid grid-cols-6 gap-1">
          <button
            v-for="(tile, i) in unknownTiles"
            :key="'u' + i"
            type="button"
            class="rounded border border-yellow-600"
            :title="t(':pick')"
            @click="pick((id) => labelReserve(i, id))"
          >
            <TroopPortrait :troop="null">
              <span :class="COUNT_CLASS" class="text-yellow-400">{{
                tile.count
              }}</span>
            </TroopPortrait>
          </button>
          <div
            v-for="r in reserveList"
            :key="r.troop.id"
            class="rounded border border-gray-700"
          >
            <TroopPortrait :troop="r.troop" :src="images[r.troop.portrait]">
              <button
                v-if="rankUp(r.troop)"
                type="button"
                :class="[
                  CORNER_CLASS,
                  RANK_CLASS[r.troop.rank] ?? 'text-gray-400',
                ]"
                class="left-0 rounded-br"
                :title="t(':rank_up')"
                @click="rerankReserve(r.troop)"
              >
                {{ rankMark(r.troop) }}
              </button>
              <input
                type="number"
                min="0"
                :class="COUNT_CLASS"
                class="w-11"
                :value="r.count"
                @mousedown.stop
                @change="
                  setReserve(
                    r.troop.id,
                    ($event.target as HTMLInputElement).valueAsNumber,
                  )
                "
              />
            </TroopPortrait>
          </div>
          <button
            type="button"
            class="flex aspect-[7/6] items-center justify-center rounded border border-dashed border-gray-600 text-gray-400 hover:text-gray-100"
            :title="t(':reserve_add')"
            @click="pick(addReserve)"
          >
            <i class="fas fa-plus"></i>
          </button>
        </div>
        <div class="flex items-center gap-2 text-xs text-gray-500">
          <span>{{ t(":reserve_scroll") }}</span>
          <button
            type="button"
            class="shrink-0 rounded bg-gray-700 px-2 text-gray-200 hover:bg-gray-600"
            @click="config.reserve = {}"
          >
            {{ t(":reserve_clear") }}
          </button>
        </div>
      </template>

      <template v-if="mode === 'battle' && battle">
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

        <!-- Enemy grid: row II (back) above row I (front), as in game. Every cell can be edited. -->
        <div v-for="row in ROWS" :key="row" :class="GRID_CLASS">
          <span
            class="self-center text-xs text-gray-500"
            :title="t(row === 'back' ? ':back' : ':front')"
            >{{ row === "back" ? "II" : "I" }}</span
          >
          <div
            v-for="cell in grid.filter((c) => c.row === row)"
            :key="cell.key"
            class="flex flex-col gap-0.5"
          >
            <TroopPortrait
              :troop="cell.troop"
              :src="cell.troop ? images[cell.troop.portrait] : undefined"
              class="border"
              :class="
                cell.count ? 'border-gray-500' : 'border-gray-800 opacity-60'
              "
            >
              <button
                v-if="rankUp(cell.troop)"
                type="button"
                :class="[
                  CORNER_CLASS,
                  RANK_CLASS[cell.troop!.rank] ?? 'text-gray-400',
                ]"
                class="left-0 rounded-br"
                :title="t(':rank_up')"
                @click="setTroop(cell.key, rankUp(cell.troop)!.id)"
              >
                {{ rankMark(cell.troop!) }}
              </button>
              <button
                type="button"
                :class="CORNER_CLASS"
                class="right-0 rounded-bl"
                :title="t(':pick')"
                @click="pick((id) => label(cell.key, id))"
              >
                <i class="fas fa-pen"></i>
              </button>
              <input
                type="number"
                min="0"
                placeholder="-"
                :class="[COUNT_CLASS, cell.votes > 1 ? '' : 'text-yellow-400']"
                class="w-12"
                :title="cell.votes > 1 ? '' : t(':count_unsure')"
                :value="cell.count || ''"
                @mousedown.stop
                @change="
                  recount(
                    cell.key,
                    ($event.target as HTMLInputElement).valueAsNumber,
                  )
                "
              />
            </TroopPortrait>
            <TraitIcons v-if="cell.troop" :chips="troopChips(cell.troop)" />
            <div
              v-if="cell.troop && countersOf(cell.troop).length"
              class="grid grid-cols-3 gap-0.5"
              :title="t(':counters')"
            >
              <TroopPortrait
                v-for="c in countersOf(cell.troop)"
                :key="c.troop.id"
                :troop="c.troop"
                :src="images[c.troop.portrait]"
                class="border border-green-700"
                :title="`${c.troop.name}: ${reasonText(c.reasons)}`"
              />
            </div>
          </div>
        </div>

        <div v-if="suggestError" class="text-red-400">{{ suggestError }}</div>
        <div v-if="computing" class="text-gray-400">{{ t(":computing") }}</div>
        <!-- Suggested army: each cell faces the enemy column right above it. -->
        <div
          v-if="suggestion"
          class="flex flex-col gap-1 border-t border-gray-700 pt-1"
        >
          <div class="flex flex-wrap gap-x-2 text-xs text-gray-300">
            <span
              >{{ t(":target") }}
              <b class="text-gray-100">{{ suggestion.targetPower }}</b></span
            >
            <span
              :class="
                suggestion.power < suggestion.targetPower
                  ? 'text-red-400'
                  : 'text-green-400'
              "
              >{{ t(":army_power") }}
              <b>{{ Math.round(suggestion.power) }}</b><template
                v-if="suggestion.power < suggestion.targetPower"
              >
                ({{ t(":short") }})</template
              ></span
            >
            <span
              v-if="suggestion.wins < suggestion.scenarios"
              class="text-red-400"
              :title="t(':may_lose_hint')"
              >{{ t(":may_lose") }}</span
            >
            <span class="text-gray-300" :title="t(':losses_hint')">{{
              t(":losses", lossPercents)
            }}</span>
            <span v-if="suggestion.unknownShare > 0" class="text-yellow-400">{{
              t(":unknown_share", {
                p: Math.round(suggestion.unknownShare * 100),
              })
            }}</span>
          </div>
          <div
            v-for="part in suggestionRows"
            :key="part.key"
            :class="GRID_CLASS"
          >
            <span
              class="self-center text-xs text-gray-500"
              :title="t(part.key)"
              >{{ part.mark }}</span
            >
            <template v-for="(p, col) in part.cells" :key="col">
              <div
                v-if="p === 'siege'"
                :class="SLOT_CLASS"
                :title="t(':siege_slot')"
              >
                {{ t(":siege") }}
              </div>
              <div v-else-if="p" class="flex flex-col gap-0.5">
                <TroopPortrait
                  :troop="p.troop"
                  :src="images[p.troop.portrait]"
                  class="border border-gray-600"
                  :title="
                    [p.troop.name, p.troop.description, reasonText(p.reasons)]
                      .filter(Boolean)
                      .join('\n')
                  "
                >
                  <span
                    v-if="p.troop.rank !== 'Regular'"
                    :class="[CORNER_CLASS, RANK_CLASS[p.troop.rank]]"
                    class="left-0 rounded-br"
                    >{{ rankMark(p.troop) }}</span
                  >
                  <span
                    :class="CORNER_CLASS"
                    class="right-0 rounded-bl text-gray-300"
                    >{{ armyPower(p.troop) }}</span
                  >
                  <span
                    v-if="p.edge"
                    class="absolute bottom-0 left-0 rounded-tr bg-black/70 px-1 text-xs"
                    :class="p.edge > 0 ? 'text-green-400' : 'text-red-400'"
                    :title="t(p.edge > 0 ? ':edge_up' : ':edge_down')"
                    ><i
                      class="fas"
                      :class="
                        'fa-angle' +
                        (Math.abs(p.edge) > 1 ? 's' : '') +
                        (p.edge > 0 ? '-up' : '-down')
                      "
                    ></i
                  ></span>
                  <span
                    v-if="p.lost"
                    class="absolute bottom-0 right-0 rounded-tl bg-black/70 px-1 text-xs"
                    :class="
                      p.lost >= p.count ? 'text-red-400' : 'text-yellow-300'
                    "
                    :title="t(':lost')"
                    ><i class="fas fa-heart-crack"></i
                  ></span>
                  <span :class="COUNT_CLASS" class="px-1.5">{{ p.count }}</span>
                </TroopPortrait>
                <TraitIcons :chips="reasonChips(p.reasons)" />
              </div>
              <div v-else :class="SLOT_CLASS"></div>
            </template>
          </div>
          <div v-if="!available" class="text-xs text-yellow-400">
            {{ t(":no_reserve") }}
          </div>
          <div class="text-xs text-gray-500">{{ t(":heuristic") }}</div>
        </div>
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
import { computed, inject, onUnmounted, shallowRef, watch } from "vue";
import Widget from "../overlay/Widget.vue";
import type { ArmyCheckWidget, WidgetManager } from "../overlay/interfaces";
import { useI18nNs } from "@/web/i18n";
import { MainProcess } from "@/web/background/IPC";
import { useLatestWorker } from "@/web/latest-worker";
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
} from "./parse";
import {
  addSample,
  artSamples,
  matchMission,
  missionStacks,
  nearestTroop,
} from "./identify";
import { bestCounters, type EnemyStack, type Reason } from "./matchup";
import {
  gridPower,
  lossRange,
  type ArmyRequest,
  type Pick as ArmyPick,
  type Suggestion,
} from "./recommend";
import { reasonChips, troopChips } from "./traits";
import TraitIcons from "./TraitIcons.vue";
import TroopPicker from "./TroopPicker.vue";
import TroopPortrait from "./TroopPortrait.vue";

const ROWS = ["back", "front"] as const;
const RANK_CLASS: Record<string, string> = {
  Veteran: "text-sky-400",
  Elite: "text-orange-300",
};
const GRID_CLASS = "grid grid-cols-[1.2rem_repeat(4,minmax(0,1fr))] gap-1";
/** the count label at the bottom of a portrait, as in game */
const COUNT_CLASS =
  "absolute bottom-0 left-1/2 -translate-x-1/2 rounded-t bg-black/80 text-center text-sm font-semibold";
const SLOT_CLASS =
  "flex aspect-[7/6] items-center justify-center rounded-sm border border-dashed border-gray-700 p-0.5 text-center text-xs text-gray-400";
const CORNER_CLASS = "absolute top-0 bg-black/70 px-1 text-xs leading-tight";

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

/** portrait art path -> image, read by main from the game install */
const images = shallowRef<Record<string, string>>({});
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

const CELLS = ROWS.flatMap((row) =>
  [0, 1, 2, 3].map((column) => ({ row, column, key: `${row}${column}` })),
);

interface GridCell extends EnemyStack {
  key: string;
  votes: number;
  feature: number[] | null;
}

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

/** losses to expect, in steps of 5%: they are not known any closer */
const lossPercents = computed(() => {
  const s = suggestion.value;
  const [low, high] = lossRange(s?.power ? s.lostPower / s.power : 0).map(
    (x) => Math.round(x * 20) * 5,
  );
  return { low, high };
});

/** best counters of each enemy troop among the recruitable ones, whatever the reserve */
const counters = computed(() => {
  const d = data.value;
  const cache = new Map<string, ReturnType<typeof bestCounters>>();
  return (enemy: Troop) => {
    if (!d) return [];
    let found = cache.get(enemy.id);
    if (!found) {
      found = bestCounters(enemy, recruitable(d.troops), d.advantages);
      cache.set(enemy.id, found);
    }
    return found;
  };
});
const countersOf = (enemy: Troop) => counters.value(enemy);

/** a row's 4 cells in the player's grid order: the pick, the siege weapon's, or none */
function cellsOf(picks: ArmyPick[], siegeColumn: number | null = null) {
  return [0, 1, 2, 3].map(
    (c) =>
      picks.find((p) => p.column === c) ??
      (c === siegeColumn ? ("siege" as const) : null),
  );
}

const suggestionRows = computed(() =>
  suggestion.value
    ? [
        { key: ":front", mark: "I", cells: cellsOf(suggestion.value.front) },
        {
          key: ":back",
          mark: "II",
          cells: cellsOf(suggestion.value.back, suggestion.value.siegeColumn),
        },
      ]
    : [],
);

function reasonText(reasons: Reason[]) {
  return reasons
    .map((r) => t(`:reason.${r.code}`, { v: r.value ?? "" }))
    .join(", ");
}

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
const rankMark = (troop: Troop) =>
  troop.rank === "Regular" ? "▲" : `▲${troop.rank[0]}`;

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
      troopEdits.value = new Map();
      countEdits.value = new Map();
      mission.value = null;
    } else {
      unknownTiles.value = [];
    }
    picking.value = null;
    wm.show(props.config.wmId);
    // Portraits come from the game install: asked for once the game is surely running.
    if (data.value && !Object.keys(images.value).length) {
      MainProcess.sendEvent({
        name: "CLIENT->MAIN::army-portraits",
        payload: {
          names: [...new Set(data.value.troops.map((tr) => tr.portrait))],
        },
      });
    }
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
      return;
    }
    data.value = d;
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
      return;
    }

    const b = battle.value;
    if (!b) return;
    cells.value = gridCells(b, labels, aspect);
    mission.value = matchMission(cells.value, d.missions);
  },
);

const portraitsListener = MainProcess.onEvent(
  "MAIN->CLIENT::army-portraits",
  (e) => {
    images.value = e.images;
    if (e.error) console.warn(`army portraits: ${e.error}`);
  },
);

onUnmounted(() => {
  captureListener.abort();
  gridListener.abort();
  portraitsListener.abort();
});
</script>
