// What each crafting currency and omen does, in the game's words.
//
//   node effects.mjs --steam "/path/to/steamapps/common/Path of Exile 2"
//
// Needs `npm ci` in ../conquerors-data, whose table reader it uses.

import { readFile, writeFile } from "node:fs/promises";
import { loadSchema, makeLoader, readTable } from "../conquerors-data/game-files.mjs";

const OUT = new URL("../../renderer/public/data/craft/", import.meta.url);
const CRAFTING =
  /\bOrb\b|^Omen of |(?:Jawbone|Rib|Collarbone|Cranium|Iron|Hide|Gold|Bloodstone)$|^(?:Bloodvial|Sanguar) /;

const [flag, steam] = process.argv.slice(2);
if (flag !== "--steam" || !steam) throw new Error("usage: node effects.mjs --steam <Path of Exile 2 folder>");

const { guaranteed, runes } = JSON.parse(await readFile(new URL("craft.json", OUT), "utf8"));
const loader = await makeLoader({ steam });
const schema = await loadSchema();
const items = (await readTable(loader, schema, "BaseItemTypes")).named("Name");

/** "[ItemRarity|Rare]" -> "Rare", "[Quiver]" -> "Quiver", on one line. */
const plain = (text) =>
  text
    .replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

const table = await readTable(loader, schema, "CurrencyItems");
const texts = table.named("Description");
const effects = {};
table.named("BaseItemType").forEach((item, row) => {
  const name = items[item];
  if (texts[row] && (name in guaranteed || CRAFTING.test(name))) effects[name] = plain(texts[row]);
});
for (const [theme, rune] of Object.entries(runes)) {
  effects[rune] = `Can roll ${theme[0].toUpperCase()}${theme.slice(1)} modifiers`;
}
await writeFile(new URL("effects.json", OUT), JSON.stringify(effects, null, 1) + "\n");
console.log(`${Object.keys(effects).length} currencies`);
