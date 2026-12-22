// Extracts Conquerors of Wraeclast data (troops, missions, counters) from the
// Path of Exile 2 game files into one JSON file for the army widget.
//
//   node extract.mjs --steam "D:\SteamLibrary\steamapps\common\Path of Exile 2"
//   node extract.mjs --patch 4.4.0.5.2          (downloads from GGG's patch CDN)
//   [--out <file>]                               (default: renderer/public/data/conquerors/conquerors.json)
//
// Reading: pathofexile-dat (MIT) + the community dat-schema (MIT). Most numeric
// columns of the Conquerors tables are still unnamed in the schema, so they are
// read by POSITION, and every position is checked against known values below
// (SANITY). A game patch that moves a column fails the run instead of
// producing wrong numbers.

import * as fs from "node:fs/promises";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { FileLoader, BUNDLES_DIR, toCdnUrl } from "pathofexile-dat/bundles.js";
import { readDatFile, readColumn, getHeaderLength } from "pathofexile-dat/dat.js";
import { SCHEMA_URL, SCHEMA_VERSION, ValidFor } from "pathofexile-dat-schema";
// The widget's own feature function (TypeScript, run through Node's type stripping).
import { portraitFeature } from "../../main/src/vision/army-portrait.ts";
import { readPortraits } from "../../main/src/vision/game-art.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const args = { out: path.join(HERE, "../../renderer/public/data/conquerors/conquerors.json") };
  for (let i = 0; i < argv.length; i++) {
    const [k, v] = [argv[i], argv[i + 1]];
    if (k === "--steam") (args.steam = v), i++;
    else if (k === "--patch") (args.patch = v), i++;
    else if (k === "--out") (args.out = path.resolve(v)), i++;
    else throw new Error(`unknown argument ${k}`);
  }
  if (!args.steam === !args.patch) throw new Error("give exactly one of --steam or --patch");
  return args;
}

async function makeLoader({ steam, patch }) {
  if (steam) {
    return FileLoader.create({ fetchFile: (n) => fs.readFile(path.join(steam, BUNDLES_DIR, n)) });
  }
  const cacheDir = path.join(HERE, ".cache", patch);
  await fs.mkdir(cacheDir, { recursive: true });
  return FileLoader.create({
    async fetchFile(name) {
      const cached = path.join(cacheDir, name.replace(/\//g, "@"));
      try {
        return await fs.readFile(cached);
      } catch {}
      const res = await fetch(toCdnUrl(patch, name));
      if (!res.ok) throw new Error(`CDN ${res.status} for ${name}`);
      const bin = new Uint8Array(await res.arrayBuffer());
      await fs.writeFile(cached, bin);
      return bin;
    },
  });
}

const INT = { u16: [true, 2], u32: [true, 4], i16: [false, 2], i32: [false, 4], enumrow: [false, 4] };

function headersFor(schema, name, dat) {
  const sch = schema.tables.filter((s) => s.name === name).find((s) => s.validFor & ValidFor.PoE2);
  if (!sch) throw new Error(`no PoE2 schema for ${name}`);
  let offset = 0;
  const out = sch.columns.map((c) => {
    const h = {
      name: c.name,
      offset,
      type: {
        array: c.array,
        interval: c.interval,
        integer: INT[c.type] ? { unsigned: INT[c.type][0], size: INT[c.type][1] } : undefined,
        decimal: c.type === "f32" ? { size: 4 } : undefined,
        string: c.type === "string" ? {} : undefined,
        boolean: c.type === "bool" ? {} : undefined,
        key: c.type === "row" || c.type === "foreignrow" ? { foreign: c.type === "foreignrow" } : undefined,
      },
    };
    offset += getHeaderLength(h, dat);
    return h;
  });
  if (offset !== dat.rowLength) {
    throw new Error(`${name}: schema row length ${offset} != file ${dat.rowLength} (schema out of date?)`);
  }
  return out;
}

/** Table reader: column by position, plus raw byte access for 1-byte fields. */
async function readTable(loader, schema, name) {
  const dat = readDatFile(".datc64", await loader.getFileContents(`Data/Balance/${name}.datc64`));
  const headers = headersFor(schema, name, dat);
  const cache = new Map();
  return {
    rows: dat.rowCount,
    col(i) {
      if (!cache.has(i)) cache.set(i, readColumn(headers[i], dat));
      return cache.get(i);
    },
    byteAt(row, offset) {
      return dat.dataFixed[row * dat.rowLength + offset];
    },
  };
}

// Portrait name -> feature, computed as the widget does on screen.
async function portraitFeatures(loader, names) {
  const out = {};
  for (const [name, art] of await readPortraits(loader, names)) {
    // RGBA -> BGRA, as the screenshots the widget compares with
    const data = new Uint8Array(art.data.length);
    for (let i = 0; i < data.length; i += 4) data.set([art.data[i + 2], art.data[i + 1], art.data[i], 255], i);
    out[name] = portraitFeature({ width: art.width, height: art.height, data }, { x: 0, y: 0, width: 1, height: 1 });
  }
  return out;
}

// Small monsters that fight beside each troop. The game files name them
// (ConquerorsUnitType3) but not how many. Derived from one battle (Kinfolk
// Bestiary, 2026-12): 66 Wardrum Kin, 11 Behemoths and 8 Tortoises brought 753
// power of them. Several splits fit that sum; this one also fits the sprites
// on the field. A troop without a number here gets none (Wyvern Bat: its
// Ghouls are not measured).
const ESCORTS = {
  "Factionless/GoblinDrummerConqueors": 8,
  "Factionless/GoblinTamedBeast": 19,
  "Factionless/ElephantRhino": 2,
};

function check(cond, msg) {
  if (!cond) throw new Error(`sanity check failed: ${msg}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const loader = await makeLoader(args);
  const schema = await (await fetch(SCHEMA_URL)).json();
  if (schema.version !== SCHEMA_VERSION) throw new Error("dat-schema format changed: update pathofexile-dat");

  const T = Object.fromEntries(
    await Promise.all(
      [
        "ConquerorsTroopTypes",
        "ConquerorsUnitTypes",
        "ConquerorsMissions",
        "ConquerorsMissionEnemyTroops",
        "ConquerorsAtlasRecruits",
        "ConquerorsTroopAdvantages",
        "ConquerorsTroopProperties",
        "ConquerorsTroopTags",
        "ConquerorsTroopResistances",
        "ConquerorsTroopVeterancy",
        "ConquerorsFactions",
        "MonsterVarieties",
        "MonsterTypes",
      ].map(async (n) => [n, await readTable(loader, schema, n)]),
    ),
  );

  const ids = (t, i = 0) => T[t].col(i);
  const factions = ids("ConquerorsFactions");
  const tags = ids("ConquerorsTroopTags");
  const resists = ids("ConquerorsTroopResistances");
  const veterancy = ids("ConquerorsTroopVeterancy");
  const props = {
    id: ids("ConquerorsTroopProperties", 0),
    name: ids("ConquerorsTroopProperties", 1),
    desc: ids("ConquerorsTroopProperties", 2),
  };

  // --- Troops ------------------------------------------------------------
  const TT = T.ConquerorsTroopTypes;
  const UT = T.ConquerorsUnitTypes;
  const tt = {
    id: TT.col(0), faction: TT.col(1), name: TT.col(4), props: TT.col(6), unit: TT.col(7), escort: TT.col(12),
    power: TT.col(8), portrait: TT.col(16), desc: TT.col(19), tags: TT.col(22),
    veterancy: TT.col(23), bastionCost: TT.col(24), resists: TT.col(25),
  };
  const ut = { monster: UT.col(1), power: UT.col(2), life: UT.col(3), damage: UT.col(4) };
  // A troop fights as a monster: its armour is the one of that monster's type.
  const monsterType = T.MonsterVarieties.col(1);
  const monsterArmour = T.MonsterTypes.col(3);
  const atlasCost = new Map();
  T.ConquerorsAtlasRecruits.col(3).forEach((troop, i) => {
    if (troop !== null) atlasCost.set(troop, T.ConquerorsAtlasRecruits.col(4)[i]);
  });

  const troops = [];
  for (let i = 0; i < TT.rows; i++) {
    const unit = tt.unit[i];
    const small = tt.escort[i];
    const escorts = ESCORTS[tt.id[i].replace(/(Veteran|Elite)$/, "")];
    troops.push({
      id: tt.id[i],
      name: tt.name[i],
      faction: tt.faction[i] === null ? null : factions[tt.faction[i]],
      rank: veterancy[tt.veterancy[i]] ?? "Regular",
      power: tt.power[i],
      life: unit === null ? null : ut.life[unit],
      damage: unit === null ? null : ut.damage[unit],
      armour: unit === null ? null : monsterArmour[monsterType[ut.monster[unit]]],
      escort:
        small === null || !escorts ? null : { count: escorts, life: ut.life[small], damage: ut.damage[small] },
      tags: tt.tags[i].map((t) => tags[t]),
      resistances: tt.resists[i].map((r) => resists[r]),
      properties: tt.props[i].map((p) => ({ id: props.id[p], name: props.name[p], description: props.desc[p] })),
      // 0 means "not recruitable this way", not "free".
      bastionGold: tt.bastionCost[i] || null,
      atlasGold: atlasCost.get(i) ?? null,
      description: tt.desc[i],
      portrait: tt.portrait[i] || null,
    });
  }

  // --- Missions ----------------------------------------------------------
  const MS = T.ConquerorsMissions;
  const ms = { id: MS.col(0), name: MS.col(2), power: MS.col(5), supply: MS.col(6) };
  const ET = T.ConquerorsMissionEnemyTroops;
  const et = { mission: ET.col(0), troop: ET.col(3), count: ET.col(4) };
  const missions = [];
  for (let i = 0; i < MS.rows; i++) {
    const act = /^Conquerors_G(\d)Q\d/.exec(ms.id[i])?.[1];
    missions.push({
      id: ms.id[i],
      name: ms.name[i],
      act: act ? Number(act) : null,
      kind: act ? "campaign" : /Castle/.test(ms.id[i]) ? "castle" : "endgame",
      requiredPower: ms.power[i],
      supplies: ms.supply[i],
      enemies: [],
    });
  }
  for (let r = 0; r < ET.rows; r++) {
    // Bytes 16 and 17 of the row: the bool column the schema calls "_" and the
    // 1-byte field it cannot type. Observed: 1 = front row, 0 = back row;
    // 0..3 = column. Positional, so checked in SANITY.
    missions[et.mission[r]].enemies.push({
      troop: troops[et.troop[r]].id,
      count: et.count[r],
      row: ET.byteAt(r, 16) === 1 ? "front" : "back",
      column: ET.byteAt(r, 17),
    });
  }

  // --- Troop vs troop advantages ----------------------------------------
  const AD = T.ConquerorsTroopAdvantages;
  const advantages = [];
  for (let i = 0; i < AD.rows; i++) {
    advantages.push({ strong: troops[AD.col(0)[i]].id, weak: troops[AD.col(1)[i]].id, flag: AD.col(2)[i] });
  }

  // --- Portrait features -------------------------------------------------
  // The widget recognises a troop by comparing its on-screen portrait with
  // these, computed the same way from the game's own art.
  const portraits = await portraitFeatures(loader, [...new Set(troops.map((t) => t.portrait).filter(Boolean))]);

  // --- SANITY: positional columns against values known in game ----------
  const byId = (id) => troops.find((t) => t.id === id);
  const soldier = byId("Ezomyte/CourtGuards/CourtGuard");
  check(soldier?.name === "Ezomyte Soldier", "troop name column");
  check(soldier.power === 4 && soldier.life === 512 && soldier.damage === 26, "power/life/damage columns");
  check(
    soldier.armour === 0 && byId("Karui/LivingKaruiOneHandMace")?.armour === 25,
    "monster armour column",
  );
  const drummer = byId("Factionless/GoblinDrummerConqueors")?.escort;
  check(soldier.escort === null && drummer?.life === 144 && drummer.damage === 8, "escort unit column");
  check(soldier.bastionGold === 38, "bastion gold column");
  check(byId("Factionless/VaalSavageSpearThrower")?.atlasGold === 175, "atlas gold column");
  check(soldier.properties.some((p) => p.id === "BlocksRanged"), "properties column");
  check(byId("Factionless/VaalSavageGiantElite")?.rank === "Elite", "veterancy column");
  const forest = missions.find((m) => m.id === "Conquerors_G1Q1_ForestOutpost");
  check(forest?.requiredPower === 42 && forest.supplies === 10, "mission power/supply columns");
  check(
    forest.enemies.map((e) => `${e.count}${e.row[0]}${e.column}`).join() === "7f0,8b0,9f1",
    "enemy count/row/column fields",
  );

  check(portraits[soldier.portrait]?.length === 108, "portrait art");

  const out = {
    source: args.steam ? "steam" : `patch ${args.patch}`,
    note: "Extracted from Path of Exile 2 game files. Game data belongs to Grinding Gear Games.",
    troops,
    missions,
    advantages,
    portraits,
  };
  await fs.mkdir(path.dirname(args.out), { recursive: true });
  // One line per number array (portrait features), the rest indented.
  const json = JSON.stringify(out, null, 1).replace(/\[\n(?:\s*-?[\d.]+,?\n)+\s*\]/g, (m) => `[${m.match(/-?[\d.]+/g).join(",")}]`);
  await fs.writeFile(args.out, json + "\n");
  console.log(
    `${troops.length} troops (${troops.filter((t) => t.rank === "Regular").length} regular), ` +
      `${missions.length} missions, ${advantages.length} advantages -> ${args.out}`,
  );
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
