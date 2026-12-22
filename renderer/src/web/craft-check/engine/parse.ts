import { poolOf } from "./engine";
import type {
  BaseDef,
  Dataset,
  Item,
  ItemMod,
  ModDef,
  Rarity,
  Unrevealed,
} from "./types";

const SEPARATOR = /^-{4,}$/;
const RARITIES: Rarity[] = ["Normal", "Magic", "Rare", "Unique"];
const RUNE = /\s*\((?:added )?rune\)$/i;
const ENCHANT = /\s*\(enchant\)$/i;
const LINE_TAG =
  /\s*\((fractured|desecrated|crafted|implicit|unscalable value)\)$/i;
const HEADER = /^\{\s*(.*?)\s*\}$/;
const RANGE = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g;

export type ParseError =
  /** not an item, or not in English */
  | "not_item"
  /** an item without prefix/suffix crafting, or a base missing from the data */
  | "unsupported"
  | "unique"
  /** copied without the { Prefix Modifier ... } headers */
  | "not_advanced";

export type ParseResult = { item: Item } | { error: ParseError };

/** Numbers and ranges become one symbol: "+72(70-84) to maximum Life" and "+(70-84) to maximum Life" end up the same. */
function template(text: string): string {
  return text
    .replace(/[—–]/g, "-")
    .replace(/#|-?\d+(?:\.\d+)?\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g, "¤")
    .replace(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g, "¤")
    .replace(/\d+(?:\.\d+)?/g, "¤")
    .replace(/[+-]¤/g, "¤")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const rolledValues = (text: string): number[] =>
  [...text.replace(/\([^)]*\)/g, "").matchAll(/\d+(?:\.\d+)?/g)].map((m) =>
    Number(m[0]),
  );

const ranges = (text: string): Array<[number, number]> =>
  [...text.matchAll(RANGE)].map((r) => {
    const [a, b] = [Math.abs(Number(r[1])), Math.abs(Number(r[2]))];
    return a < b ? [a, b] : [b, a];
  });

/** How far the rolled values are from the ranges of the mod (0 = all inside). */
function distance(def: ModDef, values: number[]): number {
  const bounds = [
    ...def.x.matchAll(new RegExp(`${RANGE.source}|\\d+(?:\\.\\d+)?`, "g")),
  ].map((r): [number, number] =>
    r[1] === undefined ? [Number(r[0]), Number(r[0])] : ranges(r[0])[0],
  );
  return bounds.reduce((sum, [lo, hi], i) => {
    const v = values[i];
    if (v === undefined) return sum + 1;
    return sum + Math.max(lo - v, v - hi, 0);
  }, 0);
}

/** Every mod that can be on this base, whatever put it there. */
function candidatesOf(ds: Dataset, item: Item): ModDef[] {
  const pool = poolOf(ds, item);
  const indexes = new Set([
    ...pool.normal.map(([mod]) => mod),
    ...Object.values(pool.unlock).flat(),
    ...pool.desecrated,
    ...pool.breach,
    ...pool.genesis,
    ...pool.bloodmark,
    ...pool.guaranteed.map(([, mod]) => mod),
  ]);
  return [...indexes].map((i) => ds.mods[i]);
}

/** Links a mod of the item to the data: by its text, then its name, then the value range. */
function resolve(candidates: ModDef[], mod: ItemMod): ModDef | null {
  const text = mod.lines.join(" ");
  const pattern = template(text);
  const values = rolledValues(text);
  const written = JSON.stringify(ranges(text));
  let hits = candidates.filter(
    (m) => m.t === mod.affix && template(m.x) === pattern,
  );
  const named = hits.filter((m) => m.n === mod.name);
  if (named.length) hits = named;
  // 15 is in 10-15 and in 15-20: the range written on the item says which.
  const off = (m: ModDef) =>
    distance(m, values) + (JSON.stringify(ranges(m.x)) === written ? 0 : 1e-6);
  return hits.length ? hits.reduce((a, b) => (off(b) < off(a) ? b : a)) : null;
}

function findBase(
  ds: Dataset,
  raw: string,
  cls: string,
  exact: boolean,
): [string, BaseDef] | null {
  const name = raw.replace(/^(?:(?:Superior|Exceptional|Vestigial)\s+)+/, "");
  if (ds.bases[name]) return [name, ds.bases[name]];
  if (exact) return null;
  // Name of a Magic item, "<prefix> <base> <suffix>": the longest base in it.
  const inside = Object.entries(ds.bases).filter(
    ([base, def]) => def.c === cls && ` ${name} `.includes(` ${base} `),
  );
  return inside.sort((a, b) => b[0].length - a[0].length)[0] ?? null;
}

/** Mods under headers like `{ Fractured Prefix Modifier "Hale" (Tier: 8) — Life }`. */
function parseMods(sections: string[][]): ItemMod[] {
  const out: ItemMod[] = [];
  for (const section of sections) {
    let current: ItemMod | null = null;
    for (const line of section) {
      const header = HEADER.exec(line)?.[1];
      if (header !== undefined) {
        current = /Enhancement/i.test(header) ? null : fromHeader(header);
        if (current) out.push(current);
      } else if (current && !/^\(.*\)$/.test(line) && !RUNE.test(line)) {
        addLine(current, line);
      }
    }
  }
  return out;
}

/** What an unrevealed mod will become, from its header or its line. */
function unrevealedSource(text: string): Unrevealed | undefined {
  if (/\bBloodmark\b/i.test(text)) return { type: "bloodmark", tag: null };
  if (/\bForgemark\b/i.test(text)) {
    const min = /Perfect/i.test(text) ? 50 : /Greater/i.test(text) ? 35 : 0;
    return { type: "forgemark", min };
  }
  if (/Unrevealed/i.test(text)) {
    return { type: "bone", min: 0, lord: null, altered: false };
  }
}

function fromHeader(header: string): ItemMod {
  const label = header.split('"')[0];
  const source = unrevealedSource(header);
  return {
    affix: /\bPrefix\b/i.test(label)
      ? "p"
      : /\bSuffix\b/i.test(label)
        ? "s"
        : null,
    name: /"([^"]+)"/.exec(header)?.[1] ?? null,
    lines: [],
    fractured: /\bFractured\b/i.test(label),
    desecrated: /\bDesecrated\b/i.test(label),
    crafted: /\bCrafted\b/i.test(label),
    pending: !!source,
    source,
    def: null,
  };
}

function addLine(mod: ItemMod, raw: string): void {
  let line = raw;
  for (let tag = LINE_TAG.exec(line); tag; tag = LINE_TAG.exec(line)) {
    const kind = tag[1].toLowerCase();
    if (kind === "fractured") mod.fractured = true;
    if (kind === "desecrated") mod.desecrated = true;
    if (kind === "crafted") mod.crafted = true;
    line = line.slice(0, tag.index);
  }
  mod.source ??= unrevealedSource(line);
  mod.pending = !!mod.source;
  mod.lines.push(line);
}

/** Reads the game's advanced item copy (English). */
export function parseItem(ds: Dataset, text: string): ParseResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) =>
      l
        .trim()
        // A range across zero is written "(-40-+40)".
        .replace(
          /\(([+-]?[\d.]+)-\+?(-?[\d.]+)\)/g,
          (_, a: string, b: string) => `(${a.replace("+", "")}-${b})`,
        )
        .replace(/\s+[—–-]\s+Unscalable Value$/i, ""),
    )
    .filter(Boolean);
  const cls = /^Item Class: (.+)$/.exec(lines[0] ?? "")?.[1];
  const rarity = /^Rarity: (.+)$/.exec(lines[1] ?? "")?.[1] as Rarity;
  if (!cls) return { error: "not_item" };
  if (!RARITIES.includes(rarity)) return { error: "unsupported" };

  const sections: string[][] = [[]];
  for (const line of lines) {
    if (SEPARATOR.test(line)) sections.push([]);
    else sections[sections.length - 1].push(line);
  }
  const head = sections[0].slice(2);
  const base = findBase(
    ds,
    head[1] ?? head[0] ?? "",
    cls,
    head.length > 1 || rarity === "Normal",
  );
  if (!base) return { error: "unsupported" };
  if (rarity === "Unique") return { error: "unique" };

  const first = (re: RegExp) =>
    lines.map((l) => re.exec(l)?.[1]).find(Boolean) ?? "";
  const tagged = (re: RegExp) =>
    lines.filter((l) => re.test(l)).map((l) => l.replace(re, ""));
  const item: Item = {
    rarity,
    name: head[0],
    base: base[0],
    baseDef: base[1],
    ilvl: Number(first(/^Item Level: (\d+)/)),
    corrupted: lines.some((l) => /^(?:Twice )?Corrupted$/.test(l)),
    sanctified: lines.includes("Sanctified"),
    mirrored: lines.includes("Mirrored"),
    unidentified: lines.includes("Unidentified"),
    sockets: first(/^Sockets: (.+)$/).match(/\S/g)?.length ?? 0,
    runes: tagged(RUNE),
    enchants: tagged(ENCHANT),
    mods: parseMods(sections.slice(1)),
  };
  if (rarity !== "Normal" && !lines.some((l) => HEADER.test(l))) {
    return { error: "not_advanced" };
  }
  const candidates = candidatesOf(ds, item);
  for (const mod of item.mods) {
    if (mod.affix && !mod.pending) mod.def = resolve(candidates, mod);
  }
  return { item };
}
