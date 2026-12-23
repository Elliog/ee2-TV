// Cuts affixsmith's craft data down to what the Craft widget uses.
// Usage: node build.mjs   (see README.md)
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

const COMMIT = "cc21f0de8b9f038ed33e6d4b2fa2f1829bb57808";
const SHA256 = "8875d44523b2113986a75f6def1e82ee8b360ee8d9501edfde083316e49fb1c8";
const SOURCE = `https://raw.githubusercontent.com/ThirstyFishX/affixsmith/${COMMIT}/data/craft-data.json`;
const OUT = new URL("../../renderer/public/data/craft/", import.meta.url);

/** Items with no prefix/suffix crafting of gear: left out. */
const SKIPPED = new Set([
  "LifeFlask",
  "ManaFlask",
  "UtilityFlask",
  "Map",
  "Relic",
  "TowerAugmentation",
]);

/** In the game's Mods table for sceptres, but not in the source data. */
const SCEPTRE_BLOODMARKS = [
  {
    id: "ConquerorsSceptrePuppetMasterEffect1",
    g: ["PuppeteerEffect"],
    x: "(20-30)% increased Effect of Puppet Master",
    s: ["puppet_master_effect_+%"],
  },
  {
    // The table has no usable value for this one, hence the "#".
    id: "ConquerorsSceptreAlliesGainRage1",
    g: ["RageOnHit"],
    x: "Allies in your Presence Regenerate # Rage per second if you have gained Rage Recently",
    s: ["allies_in_presence_regenerate_X_rage_per_minute_if_you_gained_rage_recently"],
  },
].map((m) => ({ n: "of Blood", t: "s", l: 65, tags: ["conquerors_karui_mod"], ...m }));

const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`${SOURCE}: HTTP ${response.status}`);
const raw = Buffer.from(await response.arrayBuffer());
const hash = createHash("sha256").update(raw).digest("hex");
if (hash !== SHA256) throw new Error(`unexpected content: sha256 ${hash}`);
const src = JSON.parse(raw.toString("utf8"));

const mods = [];
const modIndex = new Map();
function addMod(mod) {
  if (!modIndex.has(mod.id)) modIndex.set(mod.id, mods.push(mod) - 1);
  return modIndex.get(mod.id);
}
function keepMod(i) {
  const { id, n, t, l, g, tags, x, s } = src.mods[i];
  return addMod({ id, n, t, l, g, tags, x, s: s.map(([stat]) => stat) });
}

const pools = [];
const poolIndex = new Map();
function keepPool(i, kind) {
  if (!poolIndex.has(i)) {
    const p = src.pools[i];
    const bloodmark = p.bloodmark.map(keepMod);
    if (kind === "Sceptre" && !bloodmark.length) bloodmark.push(...SCEPTRE_BLOODMARKS.map(addMod));
    const pool = {
      wq: p.wq,
      normal: p.normal.map(([mod, weight]) => [keepMod(mod), weight]),
      desecrated: p.desecrated.map(keepMod),
      breach: p.breach.map(keepMod),
      genesis: p.genesis.map(keepMod),
      unlock: Object.fromEntries(Object.entries(p.unlock).map(([theme, list]) => [theme, list.map(keepMod)])),
      corrupted: p.corrupted.map(keepMod),
      bloodmark,
      guaranteed: p.guaranteed.map(([currency, mod]) => [currency, keepMod(mod)]),
    };
    poolIndex.set(i, pools.push(pool) - 1);
  }
  return poolIndex.get(i);
}

const bases = {};
for (const [name, { c, k, p }] of Object.entries(src.bases)) {
  if (!SKIPPED.has(k)) bases[name] = { c, k, p: keepPool(p, k) };
}

// Essences, alloys and liquid emotions: what their description says.
const guaranteed = {};
for (const [name] of pools.flatMap((p) => p.guaranteed)) {
  const text = src.currencies[name]?.d;
  if (text === undefined) continue;
  guaranteed[name] = {
    upgradesMagic: text.startsWith("Upgrades a Magic"),
    crafted: /\bCrafted\b/.test(text),
    fractured: /\bFractured\b/.test(text),
  };
}

// Runes that change which mods, or how many, the item can have.
const runes = {};
for (const { n, fx } of src.augments)
  for (const { k, x } of fx) {
    const line = x.find((l) => /^Can roll .+ modifiers$|(?:Prefix|Suffix) Modifier allowed$|additional Crafted/.test(l));
    if (line) runes[n] = { line, kinds: k };
  }

await mkdir(OUT, { recursive: true });
await writeFile(
  new URL("craft.json", OUT),
  JSON.stringify({ gameVersion: src.gameVersion, builtAt: src.builtAt, mods, pools, bases, guaranteed, runes }) + "\n",
);
console.log(`${mods.length} mods, ${pools.length} pools, ${Object.keys(bases).length} bases`);
