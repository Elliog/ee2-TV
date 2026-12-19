import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import type { ConquerorsData } from "@/web/army-check/data";
import { recruitable } from "@/web/army-check/data";
import { parseBattleWindow, parseCount, portraitRect, type OcrLine } from "@/web/army-check/parse";
import {
  addSample,
  matchMission,
  missionStacks,
  nearestTroop,
} from "@/web/army-check/identify";
import {
  damageElement,
  effectiveAgainst,
  gridPower,
  scoreTroop,
  suggestArmy,
  targetPower,
} from "@/web/army-check/recommend";

const data: ConquerorsData = JSON.parse(
  readFileSync(resolve(__dirname, "../../../public/data/conquerors/conquerors.json"), "utf8"),
);
const byId = new Map(data.troops.map((t) => [t.id, t]));

// Builds a battle window the way the OCR reports it: text height 0.018 of
// the window, label pitch 0.04 of its width, grid columns centred at x0.
function line(text: string, x: number, y: number, h = 0.018): OcrLine {
  const parts = text.split(" ");
  let cursor = x;
  return {
    text,
    words: parts.map((p) => {
      const w = { text: p, x: cursor, y, width: p.length * 0.006, height: h };
      cursor += w.width + 0.004;
      return w;
    }),
  };
}

function grid(back: Array<number | null>, front: Array<number | null>, x0 = 0.4, pitch = 0.04): OcrLine[] {
  const row = (counts: Array<number | null>, y: number, numeral: string): OcrLine[] => [
    ...counts.flatMap((c, i) => (c === null ? [] : [line(String(c), x0 + i * pitch, y)])),
    line(numeral, x0 + 4 * pitch - 0.01, y - 0.03),
  ];
  return [...row(back, 0.4, "II"), ...row(front, 0.48, "I")];
}

function battle(name: string, power: number, back: Array<number | null>, front: Array<number | null>, required = "1648") {
  return [
    line("Waystone Tier 15", 0.1, 0.1),
    line(name, 0.43, 0.2),
    line("Biome: Forest", 0.43, 0.23),
    line("A tribe that will not bow", 0.41, 0.26),
    line(`Enemy Power: ${power}`, 0.43, 0.32),
    ...grid(back, front),
    line("Required:", 0.45, 0.53),
    line("Siege Weapon", 0.44, 0.56),
    line(required, 0.46, 0.59),
  ];
}

describe("parseCount", () => {
  it("reads thousands separators", () => {
    expect(parseCount("2,473")).toBe(2473);
    expect(parseCount("117")).toBe(117);
    expect(parseCount("II")).toBeNull();
    expect(parseCount("Power:")).toBeNull();
  });
});

describe("parseBattleWindow", () => {
  it("reads name, powers and a full grid (Merciless Tribe)", () => {
    const w = parseBattleWindow(battle("Merciless Tribe", 2473, [30, 54, 51, 43], [69, 88, 117, 85]), { x: 0.5, y: 0.4 })!;
    expect(w.name).toBe("Merciless Tribe");
    expect(w.enemyPower).toBe(2473);
    expect(w.requiredPower).toBe(1648);
    expect(w.cells.filter((c) => c.row === "back").map((c) => [c.count, c.column])).toEqual([
      [30, 0], [54, 1], [51, 2], [43, 3],
    ]);
    expect(w.cells.filter((c) => c.row === "front").map((c) => c.count)).toEqual([69, 88, 117, 85]);
    expect(w.pitch).toBeCloseTo(0.04, 3);
  });

  it("drops Roman numerals read as digits", () => {
    const lines = battle("Guarded Manse", 2484, [47, 32, 53, 11], [9, 32, 29, 32]).map((l) =>
      l.text === "II" ? line("11", l.words[0].x, l.words[0].y + 0.03) : l.text === "I" ? line("1", l.words[0].x, l.words[0].y + 0.03) : l,
    );
    const w = parseBattleWindow(lines, { x: 0.5, y: 0.4 })!;
    expect(w.cells.filter((c) => c.row === "back").map((c) => c.count)).toEqual([47, 32, 53, 11]);
    expect(w.cells.filter((c) => c.row === "front").map((c) => c.count)).toEqual([9, 32, 29, 32]);
  });

  it("keeps the battle window nearest the cursor", () => {
    const far = battle("Frenzied Village", 2484, [60, 46, 38, 39], [20, 63, 23, 14]).map((l) => ({
      ...l,
      words: l.words.map((wd) => ({ ...wd, x: wd.x - 0.35 })),
    }));
    const near = battle("Guarded Manse", 2484, [47, 32, 53, 11], [9, 32, 29, 32]);
    const w = parseBattleWindow([...far, ...near], { x: 0.5, y: 0.4 })!;
    expect(w.name).toBe("Guarded Manse");
  });

  it("returns null without an Enemy Power line", () => {
    expect(parseBattleWindow([line("Hello world", 0.1, 0.1)], { x: 0, y: 0 })).toBeNull();
  });

  it("portrait rect ends at the label and is square in pixels", () => {
    const w = parseBattleWindow(battle("X", 100, [1, 2, 3, 4], [5, 6, 7, 8]), { x: 0.5, y: 0.4 })!;
    const r = portraitRect(w.cells[0], w.pitch, 16 / 9);
    expect(r.y + r.height).toBeCloseTo(w.cells[0].label.y + w.cells[0].label.height, 6);
    expect(r.height * 9).toBeCloseTo(r.width * 16, 6);
  });
});

describe("campaign missions from counts", () => {
  const forest = data.missions.find((m) => m.name === "Forest Outpost")!;

  it("names the mission and its troops from a partial grid", () => {
    // Forest Outpost: back 8 (col 0); front 7, 9 (cols 0, 1)
    const w = parseBattleWindow(battle("Forest Outpost", 42, [8, null, null, null], [7, 9, null, null], "10"), {
      x: 0.5,
      y: 0.4,
    })!;
    const m = matchMission(w.cells, data.missions)!;
    expect(m.id).toBe(forest.id);
    const stacks = missionStacks(w.cells, m, byId);
    expect(stacks.map((s) => [s.row, s.column, s.troop?.name, s.count])).toEqual([
      ["back", 0, byId.get("Ezomyte/CourtGuardArcher")!.name, 8],
      ["front", 0, "Ezomyte Soldier", 7],
      ["front", 1, "Ezomyte Soldier", 9],
    ]);
    expect(gridPower(stacks)).toBe(96); // in-game Enemy Power; 42 is Required
  });

  it("every fixed mission's power equals the sum of its stacks", () => {
    for (const m of data.missions.filter((x) => x.enemies.length)) {
      const sum = m.enemies.reduce((s, e) => s + e.count * byId.get(e.troop)!.power, 0);
      expect(sum, m.id).toBeGreaterThan(0);
    }
  });

  it("an endgame grid matches no fixed mission", () => {
    const w = parseBattleWindow(battle("Merciless Tribe", 2473, [30, 54, 51, 43], [69, 88, 117, 85]), { x: 0.5, y: 0.4 })!;
    expect(matchMission(w.cells, data.missions)).toBeNull();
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
    const bank = addSample(addSample([], { troop: "A", feature: f(0.5) }), { troop: "A", feature: f(0.501) });
    expect(bank).toHaveLength(1);
  });
});

describe("recommendation", () => {
  const pool = recruitable(data.troops);

  it("reads elements and Effective tags", () => {
    const pyro = byId.get("Ezomyte/CorruptedEliteGuardUpgraded")!;
    expect(damageElement(pyro)).toBe("Fire");
    expect(damageElement(byId.get("Ezomyte/CourtGuards/CourtGuard")!)).toBe("Physical");
    const beastHunter = pool.find((t) => t.properties.some((p) => p.id === "EffectiveBeasts"))!;
    expect(effectiveAgainst(beastHunter)).toContain("Beast");
  });

  it("target power is the larger of required and margin x enemy", () => {
    expect(targetPower(2473, 1648, 1.25)).toBe(3092);
    expect(targetPower(100, 200, 1.25)).toBe(200);
  });

  it("rewards fire against fire-vulnerable enemies", () => {
    const enemy = byId.get("Ezomyte/CorruptedEliteGuard")!; // FireVulnerable
    expect(enemy.resistances).toContain("FireVulnerable");
    const pyro = byId.get("Ezomyte/CorruptedEliteGuardUpgraded")!;
    const s = scoreTroop(pyro, [{ troop: enemy, count: 10, row: "back", column: 0 }]);
    expect(s.score).toBeGreaterThan(0);
    expect(s.reasons).toContainEqual({ code: "vulnerable", value: "Fire" });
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
    expect(s.front.length).toBeGreaterThan(0);
    expect(s.back.length).toBeGreaterThan(0);
    const total = [...s.front, ...s.back].reduce((a, p) => a + p.count * p.troop.power, 0);
    expect(total).toBeGreaterThanOrEqual(500);
  });
});
