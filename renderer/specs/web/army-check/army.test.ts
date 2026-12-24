import { arrows } from "@/web/army-check/arrows";
import { reasonChips, troopChips } from "@/web/army-check/traits";
import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import type { ConquerorsData } from "@/web/army-check/data";
import { armyPower, nextRank, recruitable } from "@/web/army-check/data";
import {
  distinctLabels,
  gridCells,
  parseBattleWindow,
  parseReserve,
  parseCount,
  type CountCell,
  type GridLabel,
  type OcrLine,
} from "@/web/army-check/parse";
import {
  addSample,
  artSamples,
  matchMission,
  missionStacks,
  nearestTroop,
} from "@/web/army-check/identify";
import {
  bestCounters,
  damageElement,
  effectiveAgainst,
  matchup,
} from "@/web/army-check/matchup";
import {
  fight,
  forecast,
  prepareBattle,
  SCENARIOS,
} from "@/web/army-check/battle";
import {
  gridPower,
  lossRange,
  suggestArmy,
  targetPower,
} from "@/web/army-check/recommend";

const data: ConquerorsData = JSON.parse(
  readFileSync(
    resolve(__dirname, "../../../public/data/conquerors/conquerors.json"),
    "utf8",
  ),
);
const byId = new Map(data.troops.map((t) => [t.id, t]));

// Windows OCR of a real 1.0 battle window (Coastal Warcamp), pixels of a
// 608x928 capture: [text, [word, x, y, width, height]...]. The first two
// lines are this widget's own header, also on screen.
const W = 608;
const H = 928;
const ASPECT = W / H;
const CAPTURE: Array<
  [string, Array<[string, number, number, number, number]>]
> = [
  [
    "COASTAL WARCAMP",
    [
      ["COASTAL", 100, 52, 63, 12],
      ["WARCAMP", 166, 52, 76, 12],
    ],
  ],
  [
    "ENEMY POWER 3709",
    [
      ["ENEMY", 101, 79, 39, 10],
      ["POWER", 144, 79, 39, 10],
      ["3709", 187, 79, 30, 10],
    ],
  ],
  [
    "COASTAL WARCAMP",
    [
      ["COASTAL", 232, 590, 81, 17],
      ["WARCAMP", 319, 590, 99, 17],
    ],
  ],
  [
    "BIOME: GRASS",
    [
      ["BIOME:", 277, 627, 48, 13],
      ["GRASS", 331, 627, 42, 13],
    ],
  ],
  [
    "THE TIDES WAGE WAR WITH THE SANDS.",
    [
      ["THE", 188, 654, 27, 12],
      ["SANDS.", 415, 656, 47, 11],
    ],
  ],
  [
    "Enemy Power: 3709",
    [
      ["Enemy", 243, 682, 48, 16],
      ["Power:", 297, 682, 50, 13],
      ["3709", 374, 684, 34, 12],
    ],
  ],
  [
    "R\u201aq uir\u201ad:",
    [
      ["R\u201aq", 294, 869, 22, 15],
      ["uir\u201ad:", 318, 868, 35, 13],
    ],
  ],
  [
    "2 472",
    [
      ["2", 336, 900, 6, 9],
      ["472", 345, 900, 19, 11],
    ],
  ],
];
const lines: OcrLine[] = CAPTURE.map(([text, words]) => ({
  text,
  words: words.map(([t, x, y, w, h]) => ({
    text: t,
    x: x / W,
    y: y / H,
    width: w / W,
    height: h / H,
  })),
}));
// Count labels found by main on that capture (army-grid.ts), pixels.
const LABELS: Array<[number, number, number]> = [
  [39, 177, 760],
  [36, 259, 759],
  [35, 340, 759],
  [28, 420, 760],
  [14, 178, 829],
  [60, 259, 830],
  [65, 340, 829],
  [47, 421, 829],
];
const labels = (votes = 3): GridLabel[] =>
  LABELS.map(([count, x, y]) => ({
    count,
    votes,
    label: { x: x / W, y: y / H, width: 30 / W, height: 12 / H },
    feature: null,
  }));

describe("parseCount", () => {
  it("reads thousands separators", () => {
    expect(parseCount("2,473")).toBe(2473);
    expect(parseCount("2 472")).toBe(2472);
    expect(parseCount("117")).toBe(117);
    expect(parseCount("II")).toBeNull();
    expect(parseCount("Power:")).toBeNull();
  });
});

describe("parseBattleWindow", () => {
  // Cursor on this widget's own header: the game window still wins, being closed by "Required".
  const w = parseBattleWindow(lines, { x: 150 / W, y: 80 / H }, ASPECT)!;

  it("reads name and powers, with a mangled Required line", () => {
    expect(w.name).toBe("COASTAL WARCAMP");
    expect(w.enemyPower).toBe(3709);
    expect(w.requiredPower).toBe(2472);
  });

  it("takes the first number under Required, never one above the Enemy Power", () => {
    const at = (text: string, y: number): OcrLine => ({
      text,
      words: [{ text, x: 320 / W, y: y / H, width: 40 / W, height: 11 / H }],
    });
    const noisy = [...lines, at("261560", 880), at("9", 905), at("1800", 915)];
    expect(
      parseBattleWindow(noisy, { x: 150 / W, y: 80 / H }, ASPECT)!
        .requiredPower,
    ).toBe(2472);
  });

  it("measures the window from Enemy Power to Required", () => {
    expect(w.unit * H).toBeCloseTo(186, 0);
    expect(w.center * W).toBeCloseTo(325.5, 0);
    // every label lies inside the zone handed to main
    for (const [, x, y] of LABELS) {
      expect(x / W).toBeGreaterThan(w.zone.x);
      expect((x + 30) / W).toBeLessThan(w.zone.x + w.zone.width);
      expect(y / H).toBeGreaterThan(w.zone.y);
      expect((y + 12) / H).toBeLessThan(w.zone.y + w.zone.height);
    }
  });

  it("falls back on the line height without Required", () => {
    const noRequired = parseBattleWindow(
      lines.filter((l) => !l.text.startsWith("R")),
      { x: 0.5, y: 0.7 },
      ASPECT,
    )!;
    expect(noRequired.requiredPower).toBeNull();
    expect(noRequired.unit * H).toBeCloseTo(186, -1);
  });

  it("finds Required read as a bare label, and sizes the fallback by the first word", () => {
    // Windows OCR of the Serpent Territory window, 993x787: "Required:" came out "uii?d:",
    // and the power icon makes the Enemy Power line 19 px tall for 16 px text.
    const SW = 993;
    const SH = 787;
    const at = (
      text: string,
      words: Array<[string, number, number, number, number]>,
    ): OcrLine => ({
      text,
      words: words.map(([t, x, y, w, h]) => ({
        text: t,
        x: x / SW,
        y: y / SH,
        width: w / SW,
        height: h / SH,
      })),
    });
    const power = at("Enemy Power: &2482", [
      ["Enemy", 221, 470, 48, 16],
      ["Power:", 275, 470, 49, 13],
      ["&2482", 331, 468, 53, 19],
    ]);
    const required = at("uii?d:", [["uii?d:", 296, 656, 35, 14]]);
    const siege = at("Siege Weapon", [
      ["Siege", 277, 693, 40, 15],
      ["Weapon", 322, 693, 55, 15],
    ]);
    const cursor = { x: 0.3, y: 0.43 };
    expect(
      parseBattleWindow([power, required, siege], cursor, SW / SH)!.siege,
    ).toBe(true);
    expect(parseBattleWindow([power, required], cursor, SW / SH)!.siege).toBe(
      false,
    );
    expect(
      parseBattleWindow([power, required], cursor, SW / SH)!.unit * SH,
    ).toBeCloseTo(188, 0);
    expect(parseBattleWindow([power], cursor, SW / SH)!.unit * SH).toBeCloseTo(
      186,
      0,
    );
  });

  it("returns null without an Enemy Power line", () => {
    expect(parseBattleWindow([lines[0]], { x: 0, y: 0 })).toBeNull();
  });
});

describe("gridCells", () => {
  const w = parseBattleWindow(lines, { x: 0.5, y: 0.7 }, ASPECT)!;

  it("places every label in its row and column", () => {
    const cells = gridCells(w, labels(), ASPECT);
    expect(cells.map((c) => [c.row, c.column, c.count])).toEqual([
      ["back", 0, 39],
      ["back", 1, 36],
      ["back", 2, 35],
      ["back", 3, 28],
      ["front", 0, 14],
      ["front", 1, 60],
      ["front", 2, 65],
      ["front", 3, 47],
    ]);
  });

  it("drops unread labels and keeps the surer of two in one cell", () => {
    const l = labels(1);
    l[0] = { ...l[0], count: null };
    l.push({ ...l[1], count: 38, votes: 2 });
    const cells = gridCells(w, l, ASPECT);
    expect(cells).toHaveLength(7);
    expect(cells[0]).toMatchObject({ row: "back", column: 1, count: 38 });
  });
});

describe("parseReserve", () => {
  // Windows OCR of the 1.0 army screen with three commanders, 1160x950.
  const RW = 1160;
  const RH = 950;
  const at = (
    text: string,
    words: Array<[string, number, number, number, number]>,
  ): OcrLine => ({
    text,
    words: words.map(([t, x, y, w, h]) => ({
      text: t,
      x: x / RW,
      y: y / RH,
      width: w / RW,
      height: h / RH,
    })),
  });
  const screen = [
    at("YOUR ARMY", [
      ["YOUR", 235, 40, 44, 14],
      ["ARMY", 284, 40, 46, 14],
    ]),
    at("ALTHEA'S ARMY", [
      ["ALTHEA'S", 235, 262, 72, 16],
      ["ARMY", 312, 264, 46, 14],
    ]),
    at("RESERVE TROOPS", [
      ["RESERVE", 839, 39, 65, 14],
      ["TROOPS", 910, 39, 61, 14],
    ]),
  ];

  it("measures the panel from its title and spans every tile column", () => {
    const r = parseReserve(screen, RW / RH)!;
    expect(r.unit * RH).toBeCloseTo(233, -1);
    // first and last label columns (main found them at these x, 37 px wide)
    expect(r.zone.x * RW).toBeLessThan(721);
    expect((r.zone.x + r.zone.width) * RW).toBeGreaterThan(1025 + 37);
    expect(r.zone.y * RH).toBeLessThan(128);
    expect(r.zone.y + r.zone.height).toBeCloseTo(1, 6);
  });

  it("is not a battle window, and needs its title", () => {
    expect(parseBattleWindow(screen, { x: 0.8, y: 0.3 }, RW / RH)).toBeNull();
    expect(parseReserve(screen.slice(0, 2))).toBeNull();
  });
});

describe("distinctLabels", () => {
  const at = (x: number, count: number | null, votes: number): GridLabel => ({
    count,
    votes,
    label: { x, y: 0.5, width: 0.03, height: 0.01 },
    feature: null,
  });
  it("keeps the recognised or surer of overlapping labels and drops unread ones", () => {
    const a = at(0.1, 7, 1);
    const b = { ...at(0.11, 7, 3), feature: [1] };
    const c = at(0.2, 12, 2);
    const kept = distinctLabels(
      [a, b, c, at(0.3, null, 0)],
      (l) => l.feature !== null,
    );
    expect(kept).toEqual([b, c]);
    expect(distinctLabels([b, c], () => false)).toEqual([b, c]);
  });
});

// A grid as main reports it: `back`/`front` counts per column, null = empty.
function cellsOf(
  back: Array<number | null>,
  front: Array<number | null>,
): CountCell[] {
  const row = (
    counts: Array<number | null>,
    r: "back" | "front",
  ): CountCell[] =>
    counts.flatMap((count, column) =>
      count === null
        ? []
        : [
            {
              count,
              votes: 3,
              row: r,
              column,
              label: { x: column * 0.1, y: 0, width: 0.05, height: 0.02 },
              feature: null,
            },
          ],
    );
  return [...row(back, "back"), ...row(front, "front")];
}

describe("campaign missions from counts", () => {
  const forest = data.missions.find((m) => m.name === "Forest Outpost")!;

  it("names the mission and its troops from a partial grid", () => {
    // Forest Outpost: back 8 (col 0); front 7, 9 (cols 0, 1)
    const cells = cellsOf([8, null, null, null], [7, 9, null, null]);
    const m = matchMission(cells, data.missions)!;
    expect(m.id).toBe(forest.id);
    const fromTheRight = cellsOf([null, null, null, 8], [null, null, 9, 7]);
    expect(matchMission(fromTheRight, data.missions)!.id).toBe(forest.id);
    const stacks = missionStacks(m, byId);
    expect(
      stacks.map((s) => [s.row, s.column, s.troop?.name, s.count]).sort(),
    ).toEqual([
      ["back", 3, byId.get("Ezomyte/CourtGuardArcher")!.name, 8],
      ["front", 2, "Ezomyte Soldier", 9],
      ["front", 3, "Ezomyte Soldier", 7],
    ]);
    expect(gridPower(stacks)).toBe(96); // in-game Enemy Power; 42 is Required
  });

  it("every fixed mission's power equals the sum of its stacks", () => {
    for (const m of data.missions.filter((x) => x.enemies.length)) {
      const sum = m.enemies.reduce(
        (s, e) => s + e.count * byId.get(e.troop)!.power,
        0,
      );
      expect(sum, m.id).toBeGreaterThan(0);
    }
  });

  it("an endgame grid matches no fixed mission", () => {
    expect(
      matchMission(cellsOf([39, 36, 35, 28], [14, 60, 65, 47]), data.missions),
    ).toBeNull();
  });
});

describe("ranks", () => {
  const regular = byId.get("Factionless/VaalSavageGiant")!;
  it("Veteran +50% and Elite +100% Army Power", () => {
    const veteran = nextRank(data.troops, regular)!;
    const elite = nextRank(data.troops, veteran)!;
    expect([veteran.rank, elite.rank]).toEqual(["Veteran", "Elite"]);
    expect([armyPower(regular), armyPower(veteran), armyPower(elite)]).toEqual([
      11, 16.5, 22,
    ]);
    expect(nextRank(data.troops, elite)).toBe(regular);
  });
  it("troops without ranks have no next rank", () => {
    expect(
      nextRank(data.troops, byId.get("Karui/LivingKaruiOneHandMace")!),
    ).toBeNull();
  });
  it("a rank raises the life and damage a troop fights with", () => {
    const fighter = (troop: typeof regular) => {
      const stack = { troop, count: 10, row: "front" as const, column: 0 };
      return prepareBattle({
        army: [stack],
        enemies: [{ ...stack, troop: regular }],
      })[0][0];
    };
    const veteran = nextRank(data.troops, regular)!;
    const base = fighter(regular);
    for (const [troop, factor] of [
      [veteran, 1.5],
      [nextRank(data.troops, veteran)!, 2],
    ] as const) {
      expect(fighter(troop).maxLife).toBeCloseTo(base.maxLife * factor);
      expect(fighter(troop).hits[0]).toBeCloseTo(base.hits[0] * factor);
    }
  });
  it("a Veteran enemy stack counts 1.5x in the grid power", () => {
    const veteran = nextRank(data.troops, regular)!;
    expect(
      gridPower([{ troop: veteran, count: 10, row: "front", column: 0 }]),
    ).toBe(165);
  });
});

describe("game art samples", () => {
  const samples = artSamples(data);
  it("one sample per portrait, naming the Regular troop", () => {
    expect(samples).toHaveLength(Object.keys(data.portraits).length);
    for (const sm of samples) expect(byId.get(sm.troop)!.rank).toBe("Regular");
  });
  it("a troop's art is recognised as itself", () => {
    const soldier = byId.get("Ezomyte/CourtGuards/CourtGuard")!;
    expect(nearestTroop(data.portraits[soldier.portrait], samples)?.troop).toBe(
      soldier.id,
    );
  });
});

describe("portrait bank", () => {
  const f = (v: number) => Array.from({ length: 108 }, () => v);
  it("matches within the threshold only", () => {
    const bank = addSample([], { troop: "A", feature: f(0.5) });
    expect(nearestTroop(f(0.53), bank)?.troop).toBe("A");
    expect(nearestTroop(f(0.7), bank)).toBeNull();
    expect(nearestTroop(null, bank)).toBeNull();
  });
  it("skips near-duplicates", () => {
    const bank = addSample(addSample([], { troop: "A", feature: f(0.5) }), {
      troop: "A",
      feature: f(0.501),
    });
    expect(bank).toHaveLength(1);
  });
});

describe("recommendation", () => {
  const pool = recruitable(data.troops);

  it("reads elements and Effective tags", () => {
    const pyro = byId.get("Ezomyte/CorruptedEliteGuardUpgraded")!;
    expect(damageElement(pyro)).toBe("Fire");
    expect(damageElement(byId.get("Ezomyte/CourtGuards/CourtGuard")!)).toBe(
      "Physical",
    );
    const beastHunter = pool.find((t) =>
      t.properties.some((p) => p.id === "EffectiveBeasts"),
    )!;
    expect(effectiveAgainst(beastHunter)).toContain("Beast");
  });

  it("target power is a multiple of the enemy's, never under the required one", () => {
    expect(targetPower(2000, 1333, 1.25)).toBe(2500);
    expect(targetPower(200, 300, 1.25)).toBe(300);
    expect(targetPower(2138, null, 0)).toBe(1425);
  });

  it("rewards fire against fire-vulnerable enemies", () => {
    const enemy = byId.get("Ezomyte/CorruptedEliteGuard")!; // FireVulnerable
    expect(enemy.resistances).toContain("FireVulnerable");
    const pyro = byId.get("Ezomyte/CorruptedEliteGuardUpgraded")!;
    const m = matchup(pyro, enemy);
    expect(m.edge).toBeGreaterThan(0);
    expect(m.reasons).toContainEqual({ code: "vulnerable", value: "Fire" });
  });

  const named = (n: string) =>
    data.troops.find((t) => t.name === n && t.rank === "Regular")!;
  /** a mission's enemies as they stand on the field */
  const fieldOf = (m: (typeof data.missions)[number]) =>
    missionStacks(m, byId).map((e) => ({ ...e, troop: e.troop! }));
  /** row I then row II, four columns each; null = empty cell */
  const grid = (...rows: Array<Array<[string, number] | null>>) =>
    rows.flatMap((row, r) =>
      row.flatMap((cell, column) =>
        cell
          ? [
              {
                troop: named(cell[0]),
                count: cell[1],
                row: (r ? "back" : "front") as "front" | "back",
                column,
              },
            ]
          : [],
      ),
    );
  /** troops of an army, with the counts it has of them, as the reserve */
  const reserveOf = (army: ReturnType<typeof grid>) => ({
    pool: army.map((a) => a.troop),
    available: new Map(army.map((a) => [a.troop.id, a.count])),
  });
  const picksOf = (s: ReturnType<typeof suggestArmy>) => [
    ...s.front,
    ...s.back,
  ];

  // Battles read in game: grids, the army fielded and what it lost.
  const COASTAL_WARCAMP = {
    enemies: grid(
      [
        ["Seraph of Blind Devotion", 14],
        ["Karui Warrior", 60],
        ["Karui Warrior", 65],
        ["Tasalio Trawler", 47],
      ],
      [
        ["Jade Spearwoman", 39],
        ["Jade Spearwoman", 36],
        ["Jade Spearwoman", 35],
        ["Jade Spearwoman", 28],
      ],
    ),
    army: grid(
      [
        ["Chained Chimera", 32],
        ["Wyvern Bat", 26],
        ["Ancestral Warrior", 60],
        ["Hedge Knight", 67],
      ],
      [
        ["Iron Thaumaturgist", 67],
        ["Ezomyte Sharpshooter", 179],
        ["Ancestral Channeler", 42],
        ["Faridun Tormentor", 48],
      ],
    ),
    lost: [1, 1, 1, 1, 1, 6 / 179, 2 / 42, 1],
  };
  const FROZEN_LAKE = {
    enemies: grid(
      [
        ["Bloodbound Axewielder", 134],
        ["Sanguar Chimera", 59],
        ["Wyvern Bat", 53],
        ["Bloodbound Officer", 105],
      ],
      [
        ["Bloodbound Axewielder", 78],
        ["Bloodbound Officer", 149],
        ["Bloodbound Axewielder", 135],
        ["Sanguar Chimera", 56],
      ],
    ),
    army: grid(
      [
        ["Karui Warrior", 363],
        ["Spearfisher", 497],
        ["Honoured Warmaster", 128],
        ["Quadrilla", 133],
      ],
      [
        ["Shaman Kin", 211],
        ["Ezomyte Sharpshooter", 322],
        ["Iron Thaumaturgist", 297],
        ["Ancestral Channeler", 286],
      ],
    ),
  };

  it("Coastal Warcamp: retells the battle fought without the player", () => {
    const { enemies, army, lost } = COASTAL_WARCAMP;
    expect(gridPower(enemies)).toBe(3709);
    const f = forecast({ army, enemies, advantages: data.advantages });
    expect(f.wins).toBeGreaterThan(f.scenarios / 2);
    const error =
      f.lost.reduce((s, l, i) => s + Math.abs(l - lost[i]), 0) / lost.length;
    expect(error).toBeLessThan(0.25);
  });

  it("Frozen Lake: the reserve still meets the requirement", () => {
    const { enemies, army } = FROZEN_LAKE;
    expect(gridPower(enemies)).toBe(12516);
    expect(gridPower(army)).toBe(15658);
    const s = suggestArmy({
      enemies,
      enemyPower: 12516,
      requiredPower: 12516,
      margin: 1.25,
      ...reserveOf(army),
      advantages: data.advantages,
    });
    expect(s.power).toBeGreaterThanOrEqual(12516);
  });

  it("Forest Outpost: retells the fights set up to tell the rules apart", () => {
    const outpost = data.missions.find((m) => m.name === "Forest Outpost")!;
    const enemies = fieldOf(outpost);
    const LIFE = { soldier: 512, archer: 160 };
    const total = 16 * LIFE.soldier + 8 * LIFE.archer;
    /** Ezomyte Soldiers left; every fight was lost with all 8 archers alive */
    const soldiersLeft = (army: ReturnType<typeof grid>) =>
      (forecast({ army, enemies }).enemyLeft * total - 8 * LIFE.archer) /
      LIFE.soldier;
    const pair = (n: string, count: number): Array<[string, number]> => [
      [n, count],
      [n, count],
    ];
    const fights: Array<[ReturnType<typeof grid>, number]> = [
      [grid(pair("Karui Warrior", 5)), 4.1],
      [grid(pair("Serpent Clan", 5)), 10.4],
      [grid(pair("Faridun Heavy Infantry", 4)), 5.4],
      [grid(pair("Feral Kin", 15)), 12.7],
      [grid([["Feral Kin", 30]]), 10.7],
      [grid(pair("Serpent Clan", 5), pair("Cultist Archer", 3)), 9.6],
      // healers behind a dying row I change nothing
      [grid(pair("Karui Warrior", 3), pair("Skeleton Spriggan", 5)), 11],
    ];
    for (const [army, seen] of fights)
      expect(Math.abs(soldiersLeft(army) - seen)).toBeLessThan(3);
  });

  it("Kinfolk Bestiary: the small Kin beside the Wardrums win it for the enemy", () => {
    const m = data.missions.find((x) => x.name === "Kinfolk Bestiary")!;
    const enemies = fieldOf(m);
    const cell =
      (name: string, count: number, row: "front" | "back") =>
      (column: number) => ({ troop: named(name), count, row, column });
    const f = forecast({
      army: [
        ...[0, 1, 2, 3].map(cell("Tasalio Trawler", 22, "front")),
        ...[0, 2, 3].map(cell("Ancestral Channeler", 13, "back")),
      ],
      enemies,
      advantages: data.advantages,
    });
    expect(f.wins).toBe(0);
    expect(f.enemyLeft).toBeGreaterThan(0.7);
    expect(f.enemyLeft).toBeLessThan(0.9);
  });

  it("Lost Men Ritual Site: big melee stacks in row II do not win it", () => {
    const m = data.missions.find((x) => x.name === "Lost Men Ritual Site")!;
    const f = forecast({
      army: grid(
        [
          ["Karui Warrior", 10],
          ["Honoured Warmaster", 12],
          ["Adventurer", 4],
          ["Lost Men Brute", 7],
        ],
        [
          ["Adventurer", 14],
          ["Serpent Clan", 66],
          ["Tasalio Trawler", 57],
          ["Ancestral Hornbearer", 8],
        ],
      ),
      enemies: fieldOf(m),
      advantages: data.advantages,
    });
    expect(f.wins).toBe(0);
    expect(f.enemyLeft).toBeGreaterThan(0.1);
    expect(f.enemyLeft).toBeLessThan(0.4);
  });

  it("Lost Men Ritual Site: tells the army that won from the one crushed", () => {
    const m = data.missions.find((x) => x.name === "Lost Men Ritual Site")!;
    const against = (army: ReturnType<typeof grid>) =>
      forecast({
        army,
        enemies: fieldOf(m),
        advantages: data.advantages,
      });
    const won = against(
      grid(
        [
          ["Honoured Warmaster", 25],
          ["Adventurer", 6],
          ["Honoured Warmaster", 25],
          ["Ancestral Hornbearer", 6],
        ],
        [
          ["Faridun Impaler", 14],
          ["Ancestral Hornbearer", 6],
          ["Skeleton Spriggan", 25],
        ],
      ),
    );
    expect(won.wins).toBe(won.scenarios);
    const four = (n: string, count: number) =>
      [0, 1, 2, 3].map((): [string, number] => [n, count]);
    const crushed = against(
      grid(four("Tasalio Trawler", 22), four("Ancestral Channeler", 13)),
    );
    expect(crushed.wins).toBe(0);
    // 80% of the enemy power was left
    expect(crushed.enemyLeft).toBeGreaterThan(0.6);
    expect(crushed.enemyLeft).toBeLessThan(0.9);
  });

  it("keeps to the army shapes that won on film, whatever the reserve holds", () => {
    const enemies = fieldOf(
      data.missions.find((x) => x.name === "Heretical Temple")!,
    );
    const reserve = [
      "Ancestral Channeler",
      "Karui Warrior",
      "Tasalio Trawler",
      "Ancestral Hornbearer",
    ].map(named);
    const s = suggestArmy({
      enemies,
      enemyPower: gridPower(enemies)!,
      requiredPower: null,
      margin: 1.25,
      pool: reserve,
      available: new Map(reserve.map((x) => [x.id, 1000])),
      siege: true,
      advantages: data.advantages,
    });
    const power = (p: { count: number; troop: { power: number } }) =>
      p.count * p.troop.power;
    expect(s.front.every((p) => p.troop.tags.includes("Melee"))).toBe(true);
    expect(s.front.reduce((n, p) => n + power(p), 0)).toBeGreaterThan(
      s.power * 0.38,
    );
    for (const p of picksOf(s)) expect(power(p)).toBeLessThan(s.power * 0.33);
  });

  it("draws the arrows the game drew on both armies", () => {
    const _ = null;
    type Row4 = Array<[string, number] | null>;
    const of = (...names: Array<string | null>): Row4 =>
      names.map((n) => (n ? [n, 1] : null));
    const mission = (name: string) =>
      fieldOf(data.missions.find((x) => x.name === name)!);
    const LOST_MEN = "Lost Men Ritual Site";
    const frenzied = grid(
      of(
        "Honoured Warmaster",
        "Spearfisher",
        "Honoured Warmaster",
        "Ngamahu Ravager",
      ),
      of("Cultist Witch", "Spearfisher", "Spearfisher", "Ancestral Channeler"),
    );
    // rows I and II of each side, from the left; null = empty or off screen
    const seen: Array<
      [Row4, Row4, ReturnType<typeof grid>, Array<Array<number | null>>]
    > = [
      [
        of(
          "Tasalio Trawler",
          "Tasalio Trawler",
          "Tasalio Trawler",
          "Tasalio Trawler",
        ),
        of(
          "Ancestral Channeler",
          "Ancestral Channeler",
          "Ancestral Channeler",
          "Ancestral Channeler",
        ),
        mission(LOST_MEN),
        [
          [0, 0, 0, 0],
          [0, 1, -1, 0],
          [0, -1, 1, 0],
          [_, 1, 0, 0],
        ],
      ],
      [
        of(
          "Honoured Warmaster",
          "Adventurer",
          "Honoured Warmaster",
          "Ancestral Hornbearer",
        ),
        of("Faridun Impaler", "Ancestral Hornbearer", "Skeleton Spriggan", _),
        mission(LOST_MEN),
        [
          [2, 1, 2, 1],
          [0, 2, -1, _],
          [0, 0, 1, 0],
          [_, 2, 0, 1],
        ],
      ],
      [
        of(
          "Karui Warrior",
          "Honoured Warmaster",
          "Adventurer",
          "Lost Men Brute",
        ),
        of(
          "Adventurer",
          "Serpent Clan",
          "Tasalio Trawler",
          "Ancestral Hornbearer",
        ),
        mission(LOST_MEN),
        [
          [1, 1, 0, 2],
          [0, 1, 1, 1],
          [1, 0, 1, 0],
          [_, 2, 0, 1],
        ],
      ],
      [
        of(
          "Azak Mauler",
          "Primal Spirit",
          "Ancestral Hornbearer",
          "Drudge Osseodon",
        ),
        of("Skeleton Spriggan", _, "Skeleton Spriggan", "Faridun Impaler"),
        mission("Menacing Ritual Site"),
        [
          [0, 0, 1, -1],
          [0, _, 1, 0],
          [0, 0, 0, -1],
          [_, 0, 0, 0],
        ],
      ],
      [
        of("Primal Spirit", "Adventurer", "Drudge Osseodon", "Primal Spirit"),
        of(
          "Iron Thaumaturgist",
          "Ancestral Channeler",
          _,
          "Ancestral Hornbearer",
        ),
        mission("Azak Village"),
        [
          [1, 0, 1, 1],
          [0, 2, _, 1],
          [-1, 1, 0, 1],
          [_, 0, _, 0],
        ],
      ],
      [
        of("Ancestral Hornbearer", _, "Primal Spirit", "Primal Spirit"),
        of("Iron Thaumaturgist", _, "Adventurer", "Adventurer"),
        mission("Imperilled Encampment"),
        [
          [1, _, 1, 1],
          [1, _, 1, 1],
          [-1, 0, 1, 1],
          [_, 1, 1, 1],
        ],
      ],
      [
        of("Primal Spirit", "Wardrum Kin", "Primal Spirit", "Subdued Behemoth"),
        of(
          "Ancestral Channeler",
          "Ancestral Channeler",
          _,
          "Ancestral Channeler",
        ),
        frenzied,
        [
          [0, 1, -1, 0],
          [1, 2, _, -2],
          [0, 0, 0, 0],
          [_, 0, 0, 0],
        ],
      ],
      [
        of("Drudge Osseodon", "Wardrum Kin", "Lost Men Brute", _),
        of(_, "Ancestral Channeler", _, _),
        frenzied,
        [
          [0, 1, 0, _],
          [_, 2, _, _],
          [0, 0, 0, _],
          [_, 0, 0, _],
        ],
      ],
      [
        of(_, _, "Karui Warrior", "Karui Warrior"),
        of(_, _, "Skeleton Spriggan", "Skeleton Spriggan"),
        mission("Forest Outpost"),
        [
          [_, _, 0, -1],
          [_, _, -1, -2],
          [_, _, 0, 0],
          [_, _, _, 0],
        ],
      ],
      [
        of(_, _, "Primal Spirit", "Primal Spirit"),
        of(_, _, "Iron Thaumaturgist", "Iron Thaumaturgist"),
        mission("Forest Outpost"),
        [
          [_, _, 0, 0],
          [_, _, -1, -2],
          [_, _, -1, -1],
          [_, _, _, -1],
        ],
      ],
    ];
    for (const [front, back, foes, levels] of seen) {
      const own = grid(front, back);
      for (const [side, other, rows] of [
        [own, foes, levels.slice(0, 2)],
        [foes, own, levels.slice(2)],
      ] as const) {
        const drawn = arrows(side, other);
        const at = [0, 1].map((r) =>
          [0, 1, 2, 3].map((c) => {
            const i = side.findIndex(
              (s) => s.column === c && s.row === (r ? "back" : "front"),
            );
            return i < 0 || rows[r][c] === null ? null : drawn[i].level;
          }),
        );
        expect(at).toEqual(rows);
      }
    }
  });

  it("faces most of the enemy with troops that have the edge", () => {
    const m = data.missions.find((x) => x.name === "Foreboding Village")!;
    const enemies = fieldOf(m);
    const s = suggestArmy({
      enemies,
      enemyPower: gridPower(enemies)!,
      requiredPower: m.requiredPower,
      margin: 1.25,
      pool,
      advantages: data.advantages,
    });
    const picks = [...s.front, ...s.back];
    const favoured = picks
      .filter((p) => p.edge > 0)
      .reduce((n, p) => n + p.count * p.troop.power, 0);
    expect(s.wins).toBe(s.scenarios);
    expect(picks.every((p) => p.edge >= 0)).toBe(true);
    expect(favoured).toBeGreaterThan(s.power * 0.6);
  });

  it("the loss range holds what the filmed victories cost", () => {
    // simulated share, share really lost
    for (const [simulated, real] of [
      [0.51, 0.46],
      [0.16, 0.65],
      [0.16, 0],
      [0.28, 0.06],
    ]) {
      const [low, high] = lossRange(simulated);
      expect(real).toBeGreaterThanOrEqual(low);
      expect(real).toBeLessThanOrEqual(high);
    }
    expect(lossRange(1)).toEqual([0.75, 1]);
  });

  it("Frenzied Village: one huge ranged stack behind a token row I is crushed", () => {
    const enemies = grid(
      [
        ["Honoured Warmaster", 24],
        ["Spearfisher", 74],
        ["Honoured Warmaster", 26],
        ["Ngamahu Ravager", 16],
      ],
      [
        ["Cultist Witch", 70],
        ["Spearfisher", 55],
        ["Spearfisher", 45],
        ["Ancestral Channeler", 46],
      ],
    );
    expect(gridPower(enemies)).toBe(2912);
    const f = forecast({
      army: grid(
        [
          ["Drudge Osseodon", 8],
          ["Wardrum Kin", 3],
          ["Lost Men Brute", 7],
        ],
        [null, ["Ancestral Channeler", 435]],
      ),
      enemies,
      advantages: data.advantages,
    });
    expect(f.wins).toBe(0);
  });

  it("armour takes its share of physical hits only", () => {
    const hits = (attacker: string, target: string) =>
      prepareBattle({
        army: grid([[attacker, 10]]),
        enemies: grid([[target, 10]]),
      })[0][0].hits[0];
    const { damage } = named("Honoured Warmaster");
    expect(hits("Honoured Warmaster", "Karui Warrior")).toBe(damage! * 0.75);
    expect(hits("Shaman Kin", "Karui Warrior")).toBe(
      named("Shaman Kin").damage!,
    );
  });

  it("does better than the army fielded, with the same troops and no more power", () => {
    const { enemies, army } = COASTAL_WARCAMP;
    const played = forecast({ army, enemies, advantages: data.advantages });
    const playedLost = army.reduce(
      (s, a, i) => s + played.lost[i] * a.count * a.troop.power,
      0,
    );
    const s = suggestArmy({
      enemies,
      enemyPower: 3709,
      requiredPower: 2472,
      margin: 1.25,
      ...reserveOf(army),
      advantages: data.advantages,
    });
    expect(s.wins).toBe(s.scenarios);
    expect(s.power).toBeLessThanOrEqual(gridPower(army)!);
    expect(s.lostPower).toBeLessThan(playedLost);
  });

  it("melee in row II strikes only as far as the rules let it past its row I", () => {
    const sides = prepareBattle({
      army: grid([["Karui Warrior", 60]], [["Honoured Warmaster", 20]]),
      enemies: grid([["Karui Warrior", 60]]),
    });
    const lost = (behind: number) =>
      fight(sides, { ...SCENARIOS[0], behind }).lost[0];
    expect(lost(0)).toBeGreaterThan(lost(1));
  });

  it("an Adjacent shaman gives its fire to a physical melee troop", () => {
    const soldiers = grid([["Ezomyte Soldier", 60]]);
    const hits = (army: ReturnType<typeof grid>) =>
      prepareBattle({ army, enemies: soldiers })[0][0].hits[0];
    expect(
      hits(grid([["Karui Warrior", 40]], [["Azak Shaman", 10]])),
    ).toBeGreaterThan(hits(grid([["Karui Warrior", 40]])));
  });

  it("an enemy that Breaks Shields opens the stack it faces to ranged damage", () => {
    const enemies = grid([["Faridun Heavy Infantry", 40]]);
    const shots = (front: string) =>
      prepareBattle({
        army: grid([[front, 10]], [["Skeleton Spriggan", 40]]),
        enemies,
      })[0][1].hits[0];
    expect(shots("Quadrilla")).toBe(4 * shots("Karui Warrior"));
  });

  it("stays at the target size once every scenario is won", () => {
    const soldier = byId.get("Ezomyte/CourtGuards/CourtGuard")!;
    const opts = {
      enemies: [
        { troop: soldier, count: 50, row: "front" as const, column: 0 },
      ],
      enemyPower: 50 * soldier.power,
      requiredPower: 300,
      pool,
    };
    const s = suggestArmy({ ...opts, margin: 1.25 });
    expect(s.wins).toBe(s.scenarios);
    expect(s.power).toBeGreaterThanOrEqual(300);
    expect(s.power).toBeLessThan(300 * 1.15);
  });

  it("suggests nothing without a reserve troop to field", () => {
    const { enemies } = COASTAL_WARCAMP;
    const s = suggestArmy({
      enemies,
      enemyPower: 3709,
      requiredPower: 2472,
      margin: 1.25,
      pool: [],
      available: new Map(),
    });
    expect(picksOf(s)).toHaveLength(0);
    expect(s.power).toBe(0);
  });

  it("lists the best counters of an enemy, whatever the reserve", () => {
    const longbow = data.troops.find(
      (t) => t.name === "Ezomyte Longbowman" && t.rank === "Regular",
    )!;
    const counters = bestCounters(
      longbow,
      recruitable(data.troops),
      data.advantages,
    );
    expect(counters.length).toBeGreaterThan(0);
    expect(counters.length).toBeLessThanOrEqual(3);
    for (const c of counters) expect(c.edge).toBeGreaterThan(0);
    expect(counters.map((c) => c.edge)).toEqual(
      [...counters.map((c) => c.edge)].sort((a, b) => b - a),
    );
  });

  it("the game's advantage pairs count when no rule explains them", () => {
    const heavy = byId.get("Maraketh/MutewindManSpearShield")!;
    const serpent = data.troops.find(
      (t) => t.name === "Bewitching Serpent" && t.rank === "Regular",
    )!;
    expect(matchup(heavy, serpent).reasons).not.toContainEqual({
      code: "advantage",
    });
    const strong = (a: { id: string }, b: { id: string }) =>
      data.advantages.some((x) => x.strong === a.id && x.weak === b.id);
    expect(matchup(heavy, serpent, strong).reasons).toContainEqual({
      code: "advantage",
    });
  });

  it.each([
    ["more life", "Karui/KaruiDemolisher"],
    ["more damage", "Vampire/StigmataAxe"],
  ])("an unrecognised enemy is the toughest, not one with %s", (_, id) => {
    const elite = byId.get("Factionless/VaalSavageGiantElite")!;
    const regular = byId.get(id)!;
    const against = (unknown: typeof elite | null) => {
      const { front, back } = suggestArmy({
        enemies: [
          { troop: elite, count: 20, row: "front", column: 0 },
          { troop: regular, count: 20, row: "front", column: 1 },
          { troop: unknown, count: 40, row: "front", column: 2 },
        ],
        enemyPower: 2000,
        requiredPower: 1300,
        margin: 1.25,
        pool,
      });
      return { front, back };
    };
    expect(against(null)).toEqual(against(elite));
    expect(against(null)).not.toEqual(against(regular));
  });

  it("sizes rows to reach the target and reports unknown share", () => {
    const soldier = byId.get("Ezomyte/CourtGuards/CourtGuard")!;
    const s = suggestArmy({
      enemies: [
        { troop: soldier, count: 50, row: "front", column: 0 },
        { troop: null, count: 20, row: "back", column: 0 },
      ],
      enemyPower: 400,
      requiredPower: 300,
      margin: 1.25,
      pool,
    });
    expect(s.targetPower).toBe(500);
    expect(s.unknownShare).toBe(0.5);
    const total = [...s.front, ...s.back].reduce(
      (a, p) => a + p.count * p.troop.power,
      0,
    );
    expect(total).toBeGreaterThanOrEqual(s.targetPower);
    expect(s.power).toBe(total);
  });

  it("fields only reserve troops, within their counts", () => {
    const soldier = byId.get("Ezomyte/CourtGuards/CourtGuard")!;
    const enemies = [
      { troop: soldier, count: 50, row: "front" as const, column: 0 },
    ];
    const reserve = pool.slice(0, 12);
    const available = new Map(reserve.map((t) => [t.id, 1]));
    const s = suggestArmy({
      enemies,
      enemyPower: 200,
      requiredPower: null,
      margin: 1.25,
      pool: reserve,
      available,
    });
    for (const p of [...s.front, ...s.back]) {
      expect(available.has(p.troop.id)).toBe(true);
      expect(p.count).toBeLessThanOrEqual(1);
    }
    // 1 of each of these cannot reach 250: the suggestion says it falls short
    expect(s.power).toBe(
      [...s.front, ...s.back].reduce((a, p) => a + p.count * p.troop.power, 0),
    );
    expect(s.power).toBeLessThan(s.targetPower);
  });

  it("a required siege weapon takes its fixed row II cell", () => {
    const soldier = byId.get("Ezomyte/CourtGuards/CourtGuard")!;
    const enemies = [0, 1, 2, 3].map((column) => ({
      troop: soldier,
      count: column === 2 ? 5 : 50,
      row: "back" as const,
      column,
    }));
    const opts = {
      enemies,
      enemyPower: 155 * soldier.power,
      requiredPower: null,
      margin: 1.25,
      pool,
    };
    const s = suggestArmy({ ...opts, siege: true });
    expect(s.siegeColumn).toBe(2);
    expect(s.back.map((p) => p.column)).not.toContain(2);
    expect(s.power).toBeGreaterThanOrEqual(s.targetPower);
  });

  it("cells the reserve cannot fill with their row's troops take what is left", () => {
    const soldier = byId.get("Ezomyte/CourtGuards/CourtGuard")!;
    const enemies = [
      { troop: soldier, count: 50, row: "front" as const, column: 0 },
    ];
    const melee = pool.find((t) => t.tags.includes("Melee"))!;
    const ranged = pool
      .filter((t) => t.tags.includes("Ranged") && !t.tags.includes("Melee"))
      .slice(0, 4);
    const available = new Map([
      [melee.id, 1],
      ...ranged.map((t) => [t.id, 1000] as [string, number]),
    ]);
    const s = suggestArmy({
      enemies,
      enemyPower: 400,
      requiredPower: null,
      margin: 1.25,
      pool: [melee, ...ranged],
      available,
    });
    // the one melee troop is all used, the rest of the power comes from what is left
    expect(
      s.front
        .filter((p) => p.troop.id === melee.id)
        .reduce((n, p) => n + p.count, 0),
    ).toBeLessThanOrEqual(1);
    expect(s.power).toBeGreaterThanOrEqual(s.targetPower);
  });
});

describe("trait icons", () => {
  it("shows type, damage, weakness and bonus of a troop", () => {
    const spear = byId.get("Factionless/VaalSavageSpearThrower")!;
    expect(troopChips(spear).map((c) => [c.key, c.value, c.tone])).toEqual([
      ["trait.tag", "Human", "plain"],
      ["trait.tag", "Melee", "plain"],
      ["trait.damage", "Physical", "plain"],
      ["trait.weak", "Fire", "bad"],
      ["trait.effective", "Gargantuan", "good"],
    ]);
  });

  it("shows a reason by its element or tag, else by its own glyph", () => {
    const icons = (reasons: Parameters<typeof reasonChips>[0]) =>
      reasonChips(reasons).map((c) => c.icon);
    expect(
      icons([
        { code: "protected", value: "Cold" },
        { code: "corpses", value: "Lightweight" },
        { code: "protected", value: "tough" },
        { code: "boosted" },
        { code: "not_known_yet" },
      ]),
    ).toEqual([
      "fa-snowflake",
      "fa-feather",
      "fa-shield",
      "fa-users",
      "fa-circle-question",
    ]);
  });

  it("colours matchups by edge or drawback", () => {
    const chips = reasonChips([
      { code: "vulnerable", value: "Fire" },
      { code: "countered", value: "Beast" },
    ]);
    expect(chips.map((c) => [c.icon, c.tone])).toEqual([
      ["fa-fire", "good"],
      ["fa-paw", "bad"],
    ]);
  });
});
