<template>
  <Widget :config="config" move-handles="corners" :inline-edit="false">
    <div
      class="widget-default-style flex flex-col gap-1.5 p-2 text-sm text-gray-100"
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
        <div class="grid grid-cols-2 gap-x-3 gap-y-0.5">
          <div
            v-for="(tile, i) in unknownTiles"
            :key="'u' + i"
            class="flex items-center gap-1.5"
          >
            <span
              class="w-10 shrink-0 text-right font-semibold text-yellow-400"
              >{{ tile.count }}</span
            >
            <select
              class="w-full truncate rounded bg-gray-900 text-xs text-yellow-400"
              value=""
              @mousedown.stop
              @change="
                labelReserve(i, ($event.target as HTMLSelectElement).value)
              "
            >
              <option value="">?</option>
              <option v-for="tr in troopChoices" :key="tr.id" :value="tr.id">
                {{ tr.label }}
              </option>
            </select>
          </div>
          <div
            v-for="r in reserveList"
            :key="r.troop.id"
            class="flex items-center gap-1.5"
          >
            <input
              type="number"
              min="0"
              class="w-10 shrink-0 rounded bg-transparent text-right font-semibold"
              :value="r.count"
              @change="
                setReserve(
                  r.troop.id,
                  ($event.target as HTMLInputElement).valueAsNumber,
                )
              "
            />
            <span class="truncate">{{ r.troop.name }}</span>
            <button
              v-if="rankUp(r.troop)"
              type="button"
              class="shrink-0 px-0.5 text-xs"
              :class="RANK_CLASS[r.troop.rank] ?? 'text-gray-500'"
              :title="t(':rank_up')"
              @click="rerankReserve(r.troop)"
            >
              {{ rankMark(r.troop) }}
            </button>
          </div>
        </div>
        <div
          class="flex items-center gap-1.5 border-t border-gray-700 pt-1 text-xs"
        >
          <input
            v-model.number="addCount"
            type="number"
            min="1"
            class="w-10 rounded bg-gray-900 text-right"
          />
          <select
            class="w-full truncate rounded bg-gray-900"
            value=""
            @mousedown.stop
            @change="addReserve($event.target as HTMLSelectElement)"
          >
            <option value="">{{ t(":reserve_add") }}</option>
            <option v-for="tr in troopChoices" :key="tr.id" :value="tr.id">
              {{ tr.label }}
            </option>
          </select>
          <button
            type="button"
            class="shrink-0 rounded bg-gray-700 px-2 hover:bg-gray-600"
            @click="config.reserve = {}"
          >
            {{ t(":reserve_clear") }}
          </button>
        </div>
        <div class="text-xs text-gray-500">{{ t(":reserve_scroll") }}</div>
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

        <!-- Enemy grid: row II (back) above row I (front), as in game. Every cell can be typed in. -->
        <div
          v-for="row in ROWS"
          :key="row"
          class="grid grid-cols-[1.2rem_repeat(4,1fr)] gap-1"
        >
          <span
            class="self-center text-xs text-gray-500"
            :title="t(row === 'back' ? ':back' : ':front')"
            >{{ row === "back" ? "II" : "I" }}</span
          >
          <div
            v-for="cell in grid.filter((c) => c.row === row)"
            :key="cell.key"
            class="flex min-h-[2.6rem] flex-col rounded border px-1 py-0.5"
            :class="
              cell.count ? 'border-gray-600 bg-gray-800' : 'border-gray-800'
            "
          >
            <input
              type="number"
              min="0"
              placeholder="-"
              class="w-full rounded bg-transparent font-semibold"
              :class="cell.votes > 1 ? '' : 'text-yellow-400'"
              :title="cell.votes > 1 ? '' : t(':count_unsure')"
              :value="cell.count || ''"
              @change="
                recount(
                  cell.key,
                  ($event.target as HTMLInputElement).valueAsNumber,
                )
              "
            />
            <div class="flex items-center gap-0.5">
              <select
                class="w-full min-w-0 truncate rounded bg-gray-900 text-xs"
                :class="
                  cell.troop || !cell.count
                    ? 'text-gray-200'
                    : 'text-yellow-400'
                "
                :value="cell.troop?.id ?? ''"
                @mousedown.stop
                @change="
                  label(cell.key, ($event.target as HTMLSelectElement).value)
                "
              >
                <option value="">?</option>
                <option v-for="tr in troopChoices" :key="tr.id" :value="tr.id">
                  {{ tr.label }}
                </option>
              </select>
              <button
                v-if="rankUp(cell.troop)"
                type="button"
                class="shrink-0 px-0.5 text-xs"
                :class="RANK_CLASS[cell.troop!.rank] ?? 'text-gray-500'"
                :title="t(':rank_up')"
                @click="setTroop(cell.key, rankUp(cell.troop)!.id)"
              >
                {{ rankMark(cell.troop!) }}
              </button>
            </div>
          </div>
        </div>

        <!-- Suggested army, laid out like the game's: row II above row I. -->
        <div
          v-if="suggestion"
          class="flex flex-col gap-1 border-t border-gray-700 pt-1"
        >
          <div class="flex flex-wrap gap-x-2 text-xs text-gray-300">
            <span
              >{{ t(":target") }}
              <b class="text-gray-100">{{ suggestion.targetPower }}</b></span
            >
            <span class="text-gray-500"
              >({{ t(":margin", { m: config.margin }) }})</span
            >
            <span
              v-if="suggestion.power < suggestion.targetPower"
              class="text-red-400"
              >{{ t(":short", { n: Math.round(suggestion.power) }) }}</span
            >
            <span v-if="suggestion.unknownShare > 0" class="text-yellow-400">{{
              t(":unknown_share", {
                p: Math.round(suggestion.unknownShare * 100),
              })
            }}</span>
          </div>
          <div
            v-for="part in suggestionRows"
            :key="part.key"
            class="grid grid-cols-[1.2rem_repeat(4,1fr)] gap-1"
          >
            <span
              class="self-center text-xs text-gray-500"
              :title="t(part.key)"
              >{{ part.mark }}</span
            >
            <div
              v-for="p in part.picks"
              :key="p.troop.id"
              class="flex min-h-[3.4rem] flex-col rounded border border-gray-600 bg-gray-800 px-1 py-0.5"
              :title="
                [p.troop.description, reasonText(p.reasons)]
                  .filter(Boolean)
                  .join('\n')
              "
            >
              <div class="flex items-baseline gap-1">
                <span class="font-semibold">{{ p.count }}</span>
                <span
                  v-if="p.troop.rank !== 'Regular'"
                  class="text-xs"
                  :class="RANK_CLASS[p.troop.rank]"
                  >{{ rankMark(p.troop) }}</span
                >
                <span class="ml-auto text-xs text-gray-500">{{
                  armyPower(p.troop)
                }}</span>
              </div>
              <span class="line-clamp-2 text-xs leading-tight">{{
                p.troop.name
              }}</span>
              <span class="truncate text-xs leading-tight">
                <span
                  v-for="r in p.reasons.slice(0, 2)"
                  :key="r.code + (r.value ?? '')"
                  class="mr-1"
                  :class="
                    NEGATIVE.has(r.code) ? 'text-red-400' : 'text-green-400'
                  "
                  >{{ t(`:reason.${r.code}`, { v: r.value ?? "" }) }}</span
                >
              </span>
            </div>
          </div>
          <div v-if="!available" class="text-xs text-yellow-400">
            {{ t(":no_reserve") }}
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
import {
  gridPower,
  suggestArmy,
  type EnemyStack,
  type Reason,
} from "./recommend";

const ROWS = ["back", "front"] as const;
const RANK_CLASS: Record<string, string> = {
  Veteran: "text-sky-400",
  Elite: "text-orange-300",
};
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
/** user edits for this capture, by cell key: troop id ("" = none), count (0 = empty) */
const troopEdits = shallowRef<Map<string, string>>(new Map());
const countEdits = shallowRef<Map<string, number>>(new Map());

/** tiles of the last reserve read whose portrait was not recognised */
const unknownTiles = shallowRef<
  Array<{ count: number; feature: number[] | null }>
>([]);
const addCount = shallowRef(1);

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

const troopChoices = computed(() =>
  (data.value?.troops ?? [])
    .map((tr) => ({
      id: tr.id,
      label: tr.rank === "Regular" ? tr.name : `${tr.name} (${tr.rank})`,
    }))
    .sort((a, b) => a.label.localeCompare(b.label)),
);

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
        { key: ":back", mark: "II", picks: suggestion.value.back },
        { key: ":front", mark: "I", picks: suggestion.value.front },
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

function addReserve(select: HTMLSelectElement) {
  if (select.value && addCount.value > 0)
    setReserve(select.value, addCount.value);
  select.value = "";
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
    wm.show(props.config.wmId);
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

onUnmounted(() => {
  captureListener.abort();
  gridListener.abort();
});
</script>
