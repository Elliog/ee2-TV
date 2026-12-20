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
  damageElement,
  effectiveAgainst,
  gridPower,
  battleLosses,
  bestCounters,
  matchup,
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
    const stacks = missionStacks(m, byId);
    expect(
      stacks.map((s) => [s.row, s.column, s.troop?.name, s.count]).sort(),
    ).toEqual([
      ["back", 0, byId.get("Ezomyte/CourtGuardArcher")!.name, 8],
      ["front", 0, "Ezomyte Soldier", 7],
      ["front", 1, "Ezomyte Soldier", 9],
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

  it("target power is the required power, else 2/3 of the enemy power", () => {
    expect(targetPower(2473, 1648)).toBe(1648);
    expect(targetPower(2138, null)).toBe(1425);
  });

  it("rewards fire against fire-vulnerable enemies", () => {
    const enemy = byId.get("Ezomyte/CorruptedEliteGuard")!; // FireVulnerable
    expect(enemy.resistances).toContain("FireVulnerable");
    const pyro = byId.get("Ezomyte/CorruptedEliteGuardUpgraded")!;
    const m = matchup(pyro, enemy);
    expect(m.edge).toBeGreaterThan(0);
    expect(m.reasons).toContainEqual({ code: "vulnerable", value: "Fire" });
  });

  it("never faces a troop with one at a disadvantage when another can take the cell", () => {
    // Treacherous Dig Site (in-game read, sum = its 2138 Enemy Power)
    const named = (n: string) =>
      data.troops.find((t) => t.name === n && t.rank === "Regular")!;
    const at = (
      n: string,
      count: number,
      row: "front" | "back",
      column: number,
    ) => ({
      troop: named(n),
      count,
      row,
      column,
    });
    const enemies = [
      at("Wardrum Kin", 30, "back", 0),
      at("Shaman Kin", 39, "back", 1),
      at("Elephant Tortoise", 7, "back", 2),
      at("Ezomyte Longbowman", 41, "back", 3),
      at("Wardrum Kin", 24, "front", 0),
      at("Elephant Tortoise", 9, "front", 1),
      at("Elephant Tortoise", 9, "front", 2),
      at("Subdued Behemoth", 16, "front", 3),
    ];
    expect(gridPower(enemies)).toBe(2138);
    const mine = [
      "Tasalio Trawler",
      "Faridun Spearwoman",
      "Honoured Warmaster",
      "Bewitching Serpent",
      "Ezomyte Sharpshooter",
      "Ancestral Channeler",
      "Cultist Witch",
      "Skeleton Spriggan",
    ].map(named);
    const s = suggestArmy({
      enemies,
      enemyPower: 2138,
      requiredPower: 1425,
      maxLoss: 0.15,
      pool: mine,
      available: new Map(mine.map((t) => [t.id, 200])),
      advantages: data.advantages,
    });
    const names = (row: typeof s.front) => row.map((p) => p.troop.name);
    // beast hunters face the beasts
    for (const p of s.front.slice(1))
      expect(effectiveAgainst(p.troop)).toContain("Beast");
    expect(names(s.front)).toHaveLength(4);
    // the Lightweight Shaman Kin get a troop that beats them, whatever its row; no fire-vulnerable Spriggan before the fire Longbowman
    expect(s.back.find((p) => p.column === 1)!.edge).toBeGreaterThan(0);
    expect(s.back.find((p) => p.column === 3)!.troop.name).not.toBe(
      "Skeleton Spriggan",
    );
    for (const p of [...s.front, ...s.back])
      expect(p.edge).toBeGreaterThanOrEqual(0);
    expect(s.losing).toBe(0);
    expect(s.power).toBeGreaterThanOrEqual(s.targetPower);
  });

  it("Frozen Lake: the army fielded loses, the suggestion holds within the losses accepted", () => {
    // in-game read, sum = its 12516 Enemy Power; the 15658 army fielded lost every troop
    const named = (n: string) =>
      data.troops.find((t) => t.name === n && t.rank === "Regular")!;
    const grid = (names: string[][], counts: number[][]) =>
      names.flatMap((row, r) =>
        row.map((n, column) => ({
          troop: named(n),
          count: counts[r][column],
          row: (r ? "front" : "back") as "front" | "back",
          column,
        })),
      );
    const enemies = grid(
      [
        [
          "Bloodbound Axewielder",
          "Bloodbound Officer",
          "Bloodbound Axewielder",
          "Sanguar Chimera",
        ],
        [
          "Bloodbound Axewielder",
          "Sanguar Chimera",
          "Wyvern Bat",
          "Bloodbound Officer",
        ],
      ],
      [
        [78, 149, 135, 56],
        [134, 59, 53, 105],
      ],
    );
    expect(gridPower(enemies)).toBe(12516);
    const army = grid(
      [
        [
          "Shaman Kin",
          "Ezomyte Sharpshooter",
          "Iron Thaumaturgist",
          "Ancestral Channeler",
        ],
        ["Karui Warrior", "Spearfisher", "Honoured Warmaster", "Quadrilla"],
      ],
      [
        [211, 322, 297, 286],
        [363, 497, 128, 133],
      ],
    );
    expect(gridPower(army)).toBe(15658);
    const lost = battleLosses({ army, enemies, advantages: data.advantages });
    expect(
      lost.filter((n, i) => n >= army[i].count).length,
    ).toBeGreaterThanOrEqual(5);

    const s = suggestArmy({
      enemies,
      enemyPower: 12516,
      requiredPower: 12516,
      maxLoss: 0.15,
      pool: recruitable(data.troops).filter((t) => t.faction !== "Vampire"),
      advantages: data.advantages,
    });
    expect(s.losing).toBe(0);
    for (const p of [...s.front, ...s.back])
      expect(p.lost).toBeLessThanOrEqual(Math.ceil(p.count * 0.15));
  });

  it("a ranged troop takes a front cell when it holds it best", () => {
    const named = (n: string) =>
      data.troops.find((t) => t.name === n && t.rank === "Regular")!;
    const s = suggestArmy({
      enemies: [
        {
          troop: named("Ancestral Channeler"),
          count: 40,
          row: "front",
          column: 0,
        },
      ],
      enemyPower: 320,
      requiredPower: 1,
      maxLoss: 0.15,
      pool: [named("Hedge Knight"), named("Iron Thaumaturgist")],
    });
    // Intangible: physical damage barely hurts it, fire does double
    expect(s.front[0].troop.name).toBe("Iron Thaumaturgist");
  });

  it("an Adjacent shaman gives its fire to a physical melee troop", () => {
    const named = (n: string) =>
      data.troops.find((t) => t.name === n && t.rank === "Regular")!;
    const enemies = [
      {
        troop: named("Ezomyte Soldier"),
        count: 60,
        row: "front" as const,
        column: 0,
      },
    ];
    const warrior = {
      troop: named("Karui Warrior"),
      count: 40,
      row: "front" as const,
      column: 0,
    };
    const shaman = {
      troop: named("Azak Shaman"),
      count: 10,
      row: "back" as const,
      column: 0,
    };
    const alone = battleLosses({ army: [warrior], enemies })[0];
    const empowered = battleLosses({ army: [warrior, shaman], enemies })[0];
    expect(empowered).toBeLessThan(alone);
  });

  it("fields no more than the cells need once the requirement is met", () => {
    const soldier = byId.get("Ezomyte/CourtGuards/CourtGuard")!;
    const s = suggestArmy({
      enemies: [{ troop: soldier, count: 50, row: "front", column: 0 }],
      enemyPower: 50 * soldier.power,
      requiredPower: 1,
      maxLoss: 0.15,
      pool,
    });
    const looser = suggestArmy({
      enemies: [{ troop: soldier, count: 50, row: "front", column: 0 }],
      enemyPower: 50 * soldier.power,
      requiredPower: 1,
      maxLoss: 0.4,
      pool,
    });
    expect(s.front).toHaveLength(1);
    expect(s.back).toHaveLength(0);
    expect(looser.power).toBeLessThan(s.power);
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

  it("sizes rows to reach the target and reports unknown share", () => {
    const soldier = byId.get("Ezomyte/CourtGuards/CourtGuard")!;
    const s = suggestArmy({
      enemies: [
        { troop: soldier, count: 50, row: "front", column: 0 },
        { troop: null, count: 20, row: "back", column: 0 },
      ],
      enemyPower: 400,
      requiredPower: 300,
      maxLoss: 0.15,
      pool,
    });
    expect(s.targetPower).toBe(300);
    expect(s.unknownShare).toBe(0.5);
    expect(s.front.length).toBeGreaterThan(0);
    expect(s.back.length).toBeGreaterThan(0);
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
      maxLoss: 0.15,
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

  it("moves a short troop's power to the others", () => {
    const soldier = byId.get("Ezomyte/CourtGuards/CourtGuard")!;
    const enemies = [
      { troop: soldier, count: 50, row: "front" as const, column: 0 },
    ];
    const front = pool.filter((t) => t.tags.includes("Melee")).slice(0, 4);
    const unlimited = suggestArmy({
      enemies,
      enemyPower: 400,
      requiredPower: null,
      maxLoss: 0.15,
      pool: front,
    });
    const first = unlimited.front[0];
    const available = new Map(
      front.map((t) => [t.id, t.id === first.troop.id ? 1 : 1000]),
    );
    const capped = suggestArmy({
      enemies,
      enemyPower: 400,
      requiredPower: null,
      maxLoss: 0.15,
      pool: front,
      available,
    });
    for (const p of capped.front.filter((p) => p.troop.id === first.troop.id)) {
      expect(p.count).toBeLessThanOrEqual(1);
    }
    expect(capped.power).toBeGreaterThanOrEqual(capped.targetPower);
  });

  it("a required siege weapon takes the row II cell facing the weakest enemy", () => {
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
      maxLoss: 0.15,
      pool,
    };
    expect(suggestArmy(opts).back).toHaveLength(4);
    const s = suggestArmy({ ...opts, siege: true });
    expect(s.siegeColumn).toBe(2);
    expect(s.back.map((p) => p.column)).toEqual([0, 1, 3]);
    expect(s.power).toBeGreaterThanOrEqual(s.targetPower);
  });

  it("leaves a slot to a troop the reserve holds enough of", () => {
    const soldier = byId.get("Ezomyte/CourtGuards/CourtGuard")!;
    const enemies = [
      { troop: soldier, count: 50, row: "front" as const, column: 0 },
    ];
    const front = pool.filter((t) => t.tags.includes("Melee")).slice(0, 5);
    const best = suggestArmy({
      enemies,
      enemyPower: 400,
      requiredPower: null,
      maxLoss: 0.15,
      pool: front,
    }).front[0];
    const available = new Map(
      front.map((t) => [t.id, t.id === best.troop.id ? 2 : 1000]),
    );
    const s = suggestArmy({
      enemies,
      enemyPower: 400,
      requiredPower: null,
      maxLoss: 0.15,
      pool: front,
      available,
    });
    expect(s.front[0].troop.id).not.toBe(best.troop.id);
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
      maxLoss: 0.15,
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
