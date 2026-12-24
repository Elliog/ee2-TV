import { readFileSync } from "node:fs";
import {
  ECHOES,
  allSources,
  buildActions,
  type Action,
} from "@/web/craft-check/engine/actions";
import { affixes, poolOf, rng, slots } from "@/web/craft-check/engine/engine";
import { parseItem } from "@/web/craft-check/engine/parse";
import { planRoute } from "@/web/craft-check/engine/route";
import {
  revealDesecrated,
  revealMarks,
  tryAction,
  wellChoices,
} from "@/web/craft-check/engine/simulate";
import { toggleTarget } from "@/web/craft-check/targets";
import { modTiers } from "@/web/craft-check/tiers";
import type { Dataset, Item, ModDef } from "@/web/craft-check/engine/types";

const ds: Dataset = JSON.parse(
  readFileSync("public/data/craft/craft.json", "utf8"),
);
const actions = buildActions(ds);
const act = (name: string): Action => actions.find((a) => a.name === name)!;
const sum = (list: Array<{ p: number }>) => list.reduce((s, r) => s + r.p, 0);

const effects: Record<string, string> = JSON.parse(
  readFileSync("public/data/craft/effects.json", "utf8"),
);
test("every currency and omen has its text", () => {
  const names = [ECHOES, ...actions.flatMap((a) => [a.name, ...a.omens])];
  expect(names.filter((name) => !effects[name])).toEqual([]);
});

const copy = (...lines: string[]) => lines.join("\r\n");
const ring = (ilvl: number, ...mods: string[]) =>
  copy(
    "Item Class: Rings",
    "Rarity: Rare",
    "Dusk Loop",
    "Gold Ring",
    "--------",
    `Item Level: ${ilvl}`,
    "--------",
    "{ Implicit Modifier }",
    "12(6-15)% increased Rarity of Items found (implicit)",
    "--------",
    ...mods,
  );
const LIFE = copy(
  '{ Prefix Modifier "Stalwart" (Tier: 5) — Life }',
  "+52(40-59) to maximum Life",
);
const FIRE = copy(
  '{ Suffix Modifier "of the Volcano" (Tier: 3) — Elemental, Fire, Resistance }',
  "+33(31-35)% to Fire Resistance",
);
const COLD = copy(
  '{ Suffix Modifier "of the Penguin" (Tier: 7) — Elemental, Cold, Resistance }',
  "+12(11-15)% to Cold Resistance",
);
const FRACTURED = FIRE.replace("{ Suffix", "{ Fractured Suffix");

function read(text: string): Item {
  const result = parseItem(ds, text);
  if ("error" in result) throw new Error(result.error);
  return result.item;
}
const white = (base: string): Item => ({
  rarity: "Normal",
  name: base,
  base,
  baseDef: ds.bases[base],
  ilvl: 82,
  corrupted: false,
  sanctified: false,
  mirrored: false,
  unidentified: false,
  sockets: 0,
  runes: [],
  enchants: [],
  mods: [],
});
const baseOf = (kind: string) =>
  Object.keys(ds.bases).find((b) => ds.bases[b].k === kind)!;

describe("parseItem", () => {
  test("finds the mods, their side and their flags", () => {
    const item = read(ring(80, LIFE, FRACTURED, COLD));
    expect(item.base).toBe("Gold Ring");
    expect(affixes(item).map((m) => [m.def?.l, m.affix, m.fractured])).toEqual([
      [ds.mods.find((m) => m.n === "Stalwart")!.l, "p", false],
      [ds.mods.find((m) => m.n === "of the Volcano")!.l, "s", true],
      [ds.mods.find((m) => m.n === "of the Penguin")!.l, "s", false],
    ]);
  });

  test("reads the base of a Magic item from its name", () => {
    const item = read(
      copy(
        "Item Class: Bows",
        "Rarity: Magic",
        "Squire's Heavy Bow of Nimbleness",
        "--------",
        "Item Level: 30",
        "--------",
        '{ Prefix Modifier "Squire\'s" (Tier: 8) — Damage, Physical, Attack }',
        "17(15-19)% increased Physical Damage",
        "+18(16-20) to Accuracy Rating",
      ),
    );
    expect(item.base).toBe("Heavy Bow");
    expect(item.mods[0].def?.n).toBe("Squire's");
  });

  test("unrevealed marks keep their side and level", () => {
    const item = read(
      ring(80, LIFE, "{ Suffix Modifier }", "Greater Forgemark"),
    );
    expect(item.mods[2]).toMatchObject({
      affix: "s",
      pending: true,
      source: { type: "forgemark", min: 35 },
      def: null,
    });
  });

  test("says why an item is refused", () => {
    const error = (text: string) => parseItem(ds, text);
    expect(error("hello")).toEqual({ error: "not_item" });
    expect(error(ring(80, LIFE).replace(/\{.*\}\r\n/g, ""))).toEqual({
      error: "not_advanced",
    });
    expect(error(ring(80, LIFE).replace("Rare", "Unique"))).toEqual({
      error: "unique",
    });
    expect(error(ring(80, LIFE).replace("Gold Ring", "Unknown"))).toEqual({
      error: "unsupported",
    });
  });
});

describe("Forgemarks", () => {
  const item = read(ring(80, LIFE, FIRE));
  const [life, fire] = affixes(item);

  test("the new mod is on the side of the replaced one", () => {
    for (const mod of [life, fire]) {
      const { adds } = act("Auric Gold").run(item, undefined, mod);
      expect(sum(adds)).toBeCloseTo(1);
      expect(adds.every((r) => r.mod.t === mod.affix)).toBe(true);
    }
  });

  test("plain ones stop at item level 64, the jewel one does not", () => {
    const blocked = (name: string, on: Item) =>
      act(name).run(on, undefined, affixes(on)[0]).blocked;
    expect(blocked("Vermilion Gold", item)?.key).toBe("ilvl_max");
    expect(blocked("Vermilion Gold", { ...item, ilvl: 64 })).toBeNull();
    const jewel = tryAction(
      ds,
      white("Ruby"),
      act("Orb of Alchemy"),
      new Set(),
      rng(1),
    )!.item;
    expect(blocked("Raw Bloodstone", jewel)).toBeNull();
  });

  test("the player has to pick the mod", () => {
    expect(act("Auric Gold").run(item).blocked?.key).toBe("pick_mod");
  });

  test("several fit until they are revealed, then none", () => {
    const rand = rng(3);
    const mark = (on: Item, i: number) =>
      tryAction(ds, on, act("Eternal Gold"), new Set(), rand, affixes(on)[i])!
        .item;
    const both = mark(mark(item, 0), 1);
    expect(affixes(both).map((m) => m.pending)).toEqual([true, true]);
    const { item: done, got } = revealMarks(ds, both, rand);
    expect(got).toHaveLength(2);
    expect(affixes(done).map((m) => [m.affix, m.fractured])).toEqual([
      ["p", true],
      ["s", true],
    ]);
    const next = act("Auric Gold").run(done, undefined, affixes(done)[0]);
    expect(next.blocked?.key).toBe("has_fractured");
  });
});

describe("Bloodmarks", () => {
  test("replace a suffix, once per item", () => {
    const item = read(ring(80, LIFE, FIRE, COLD));
    const [life, fire] = affixes(item);
    const vial = act("Bloodvial of Rithva");
    expect(vial.run(item, undefined, life).blocked?.key).toBe("pick_mod");
    const marked = tryAction(ds, item, vial, new Set(), rng(1), fire)!.item;
    const again = vial.run(marked, undefined, affixes(marked)[2]);
    expect(again.blocked?.key).toBe("nothing_to_replace");
    const [revealed] = revealMarks(ds, marked, rng(1)).got;
    expect(revealed.def?.tags).toContain("conquerors_maraketh_mod");
    expect(revealed.fractured).toBe(false);
  });

  test("every Bloodvial has mods on every kind it fits, sceptres included", () => {
    expect(poolOf(ds, white(baseOf("Sceptre"))).bloodmark).toHaveLength(2);
    // Kinds without a base to drop in the game have none in its tables either.
    const none = new Set(["One Hand Axe", "Two Hand Axe", "Claw", "Flail"]);
    const shields = /Shield$|Targe|Buckler|Focus/;
    for (const kind of new Set(Object.values(ds.bases).map((b) => b.k))) {
      const vials = actions.filter(
        (a) => a.name.startsWith("Bloodvial") && a.fits(kind),
      );
      if (vials.length && !none.has(kind) && !shields.test(kind)) {
        expect(poolOf(ds, white(baseOf(kind))).bloodmark, kind).not.toEqual([]);
      }
    }
  });
});

describe("desecration", () => {
  test("a lord omen guarantees one of his mods among three choices", () => {
    const item = read(ring(80, LIFE));
    const rand = rng(5);
    for (let i = 0; i < 30; i++) {
      const trial = tryAction(
        ds,
        item,
        act("Preserved Collarbone"),
        new Set(["Omen of the Liege"]),
        rand,
      )!;
      const choices = wellChoices(ds, trial.item, trial.got[0], rand);
      expect(choices).toHaveLength(3);
      expect(choices.some((m) => m.n.includes("Amanamu"))).toBe(true);
      const done = revealDesecrated(
        trial.item,
        trial.got[0],
        choices[0],
        rand,
      ).item;
      expect(act("Preserved Collarbone").run(done).blocked?.key).toBe(
        "already_desecrated",
      );
    }
  });

  test("every choice has a tier, 1 being the highest", () => {
    const item = read(ring(80, LIFE));
    const rand = rng(7);
    const tiers = modTiers(ds, item);
    for (let i = 0; i < 30; i++) {
      const bone = act("Preserved Collarbone");
      const trial = tryAction(ds, item, bone, new Set(), rand)!;
      for (const mod of wellChoices(ds, trial.item, trial.got[0], rand))
        expect(tiers.get(mod)?.tier).toBeGreaterThanOrEqual(1);
    }
    const life = [...tiers].filter(([m]) => m.g.includes("IncreasedLife"));
    const best = life.reduce((a, b) => (b[0].l > a[0].l ? b : a));
    expect(best[1]).toEqual({ tier: 1, of: life.length });
  });
});

describe("simulation", () => {
  test("results follow the displayed odds", () => {
    const item = read(ring(80, LIFE, FIRE));
    const exalt = act("Exalted Orb");
    const { adds } = exalt.run(item);
    expect(sum(adds)).toBeCloseTo(1);
    const rand = rng(11);
    const runs = 4000;
    let prefixes = 0;
    for (let i = 0; i < runs; i++) {
      const [got] = tryAction(ds, item, exalt, new Set(), rand)!.got;
      if (got.affix === "p") prefixes++;
    }
    const expected = sum(adds.filter((r) => r.mod.t === "p"));
    expect(Math.abs(prefixes / runs - expected)).toBeLessThan(0.03);
  });

  test("the same seed gives the same craft", () => {
    const item = read(ring(80, LIFE, FIRE));
    const run = () =>
      tryAction(ds, item, act("Chaos Orb"), new Set(), rng(42))!.got[0].lines;
    expect(run()).toEqual(run());
  });

  test("long random crafts never break the item rules", () => {
    const rand = rng(7);
    const any = <T>(list: T[]) => list[Math.floor(rand() * list.length)];
    for (const kind of new Set(Object.values(ds.bases).map((b) => b.k))) {
      let item = white(baseOf(kind));
      for (let step = 0; step < 80; step++) {
        const action = any(
          actions.filter((a) => a.fits(kind) && a.name !== "Vaal Orb"),
        );
        const omens = new Set(
          action.omens.filter(
            (o) => rand() < 0.2 && o !== "Omen of Putrefaction",
          ),
        );
        const chosen = action.choices ? any(action.choices(item)) : null;
        item = tryAction(ds, item, action, omens, rand, chosen)?.item ?? item;
        const unrevealed = item.mods.find((m) => m.source?.type === "bone");
        if (unrevealed) {
          const [def] = wellChoices(ds, item, unrevealed, rand);
          if (def) item = revealDesecrated(item, unrevealed, def, rand).item;
        }
        if (rand() < 0.2) item = revealMarks(ds, item, rand).item;
        const max = slots(item);
        const groups = affixes(item).flatMap((m) => m.def?.g ?? []);
        const context = `${kind} after ${action.name}`;
        expect(max.p.used + max.s.used, context).toBeLessThanOrEqual(8);
        expect(new Set(groups).size, context).toBe(groups.length);
        if (item.mods.some((m) => m.fractured)) {
          item = white(baseOf(kind));
        }
      }
    }
    // thousands of crafts: about 4 s, more on a busy machine
  }, 30_000);
});

test("a Vaal Orb corrupts the item and ends the crafting", () => {
  const item = read(ring(80, LIFE, FIRE));
  const rand = rng(9);
  for (let i = 0; i < 50; i++) {
    const { item: done } = tryAction(
      ds,
      item,
      act("Vaal Orb"),
      new Set(),
      rand,
    )!;
    expect(affixes(done)).toHaveLength(2);
    expect(act("Exalted Orb").run(done).blocked?.key).toBe("corrupted");
  }
});

test("wanted mods list prefixes first, in the order they were picked", () => {
  const pick = (id: string, t: "p" | "s") => ({ id, t, g: [id] }) as ModDef;
  const picked = [
    pick("a", "s"),
    pick("b", "p"),
    pick("c", "s"),
    pick("d", "p"),
  ];
  const targets = picked.reduce<ModDef[]>(toggleTarget, []);
  expect(targets.map((m) => m.id)).toEqual(["b", "d", "a", "c"]);
});

describe("every mod of a base", () => {
  const boots = read(
    copy(
      "Item Class: Boots",
      "Rarity: Normal",
      "Rough Greaves",
      "--------",
      "Item Level: 82",
    ),
  );
  const sources = allSources(ds, boots);
  const find = (text: string) => {
    const mod = [...sources.keys()].find((m) => m.t && m.x.includes(text))!;
    return { mod, ...sources.get(mod)! };
  };
  const plan = (
    targets: ModDef[],
    free: (name: string) => boolean = () => true,
  ) =>
    planRoute(ds, boots, targets, actions, (n) => (free(n) ? 1 : null), {
      base: 1,
    });

  test("names the currencies that give it", () => {
    expect(find("35% increased Movement Speed").from).toEqual([]);
    expect(find("Cannot be Frozen").from).toEqual(["Bloodvial of Eldra"]);
    expect(find("reduced Poison Duration").from).toEqual(["Preserved Rib"]);
    expect(find("while Sprinting")).toMatchObject({
      from: ["Uhtred's Sidereus"],
      plannable: true,
    });
  });

  test("the plan uses a Bloodvial for a Bloodforged mod", () => {
    const { fresh } = plan([find("Cannot be Frozen").mod]);
    expect(fresh!.stages.at(-1)!.use!.name).toBe("Bloodvial of Eldra");
  });

  test("two Bloodforged mods can't be on one item", () => {
    const both = ["Cannot be Frozen", "Immune to Chill"];
    expect(plan(both.map((text) => find(text).mod)).fresh).toBeNull();
  });

  test("a fourth suffix takes Serle's Triumph, once the others are full", () => {
    const targets = ["Cold", "Fire", "Lightning", "Chaos"].map(
      (type) => find(`to ${type} Resistance`).mod,
    );
    const price = (rune: number | null) => (name: string) =>
      name === "Serle's Triumph"
        ? rune
        : ["Orb of Alchemy", "Exalted Orb", "Chaos Orb"].includes(name)
          ? 1
          : null;
    const cost = (rune: number | null) =>
      planRoute(ds, boots, targets, actions, price(rune), { base: 1 });
    const { stages } = cost(50).fresh!;
    const at = stages.findIndex(
      (stage) => stage.use?.name === "Serle's Triumph",
    );
    expect(stages[at - 1].have.length).toBeLessThanOrEqual(3);
    expect(at).toBeGreaterThan(0);
    expect(cost(null).fresh).toBeNull();
  });

  test("a socketed rune opens the place in the simulation too", () => {
    const rune = act("Serle's Triumph");
    const { item: socketed } = tryAction(ds, boots, rune, new Set(), rng(1))!;
    expect(slots(socketed, "Rare").s.max).toBe(4);
    expect(rune.run(socketed).blocked!.key).toBe("rune_present");
  });

  test("the plan puts Forgemarks on together", () => {
    const targets = [
      find("35% increased Movement Speed").mod,
      find("to maximum Life").mod,
    ];
    const { fresh } = plan(targets, (name) =>
      ["Orb of Alchemy", "Undying Hide"].includes(name),
    );
    const last = fresh!.stages.at(-1)!;
    expect(last.use!.name).toBe("Undying Hide");
    expect(last.hit).toBeGreaterThan(0);
    expect(fresh!.cost).toBeGreaterThan(1);
  });
});

describe("planRoute", () => {
  const item = read(ring(80, LIFE));
  const target = act("Exalted Orb").run(item).adds[0].mod;

  test("finds a plan and prices it", () => {
    const { better, keep } = planRoute(ds, item, [target], actions, () => 1, {
      base: 1,
    });
    expect(better).not.toBeNull();
    expect(keep!.cost).toBeGreaterThan(1);
    expect(keep!.stages.at(-1)!.have).toContain(target);
  });

  const wanted = (count: number, affix: "p" | "s") => {
    const mods: ModDef[] = [];
    for (const [i] of poolOf(ds, item).normal) {
      const mod = ds.mods[i];
      const clash = mods.some((m) => m.g.some((g) => mod.g.includes(g)));
      if (mod.t === affix && !clash && mods.length < count) mods.push(mod);
    }
    return mods;
  };
  // A few currencies: with all of them, six mods take seconds on a slow machine.
  const simple = (name: string) =>
    /^(?:Orb of (?:Transmutation|Augmentation|Annulment)|Regal Orb|Exalted Orb|Chaos Orb)$/.test(
      name,
    )
      ? 1
      : null;
  const planFor = (prefixes: number, suffixes: number) =>
    planRoute(
      ds,
      item,
      [...wanted(prefixes, "p"), ...wanted(suffixes, "s")],
      actions,
      simple,
      { base: 1 },
    );

  test.each([
    [3, 3, "Gold Ring"],
    [4, 1, "Dusk Ring"],
    [5, 0, "Penumbra Ring"],
    [0, 5, "Tenebrous Ring"],
  ])("%i prefixes and %i suffixes start from a %s", (p, s, base) => {
    const plan = planFor(p, s);
    expect(plan.base).toBe(base);
    expect(plan.fresh!.cost).toBeGreaterThan(1);
  });

  test("no base holds six prefixes", () => {
    expect(planFor(6, 0)).toMatchObject({ base: null, fresh: null });
  });

  test("uses only currencies with a price", () => {
    const { better } = planRoute(ds, item, [target], actions, () => null, {
      base: 1,
    });
    expect(better).toBeNull();
  });
});
