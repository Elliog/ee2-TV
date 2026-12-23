export type Affix = "p" | "s";
export type Rarity = "Normal" | "Magic" | "Rare" | "Unique";

export interface ModDef {
  id: string;
  /** Name in the game ("Hale", "of the Volcano"). */
  n: string;
  t: Affix | null;
  /** Item level the mod needs. */
  l: number;
  /** Mod groups: an item can't have two mods from the same group. */
  g: string[];
  tags: string[];
  /** Text with its ranges: "+(80-89) to maximum Life". */
  x: string;
  /** Stat ids; the tiers of one stat share them. */
  s: string[];
}

export interface Pool {
  /** Where the weights come from: [own page, borrowed from another class, unknown]. */
  wq: [own: number, borrowed: number, unknown: number];
  normal: Array<[mod: number, weight: number]>;
  desecrated: number[];
  /** Mods an Altered Collarbone can reveal. */
  breach: number[];
  /** Mods found only on items grown on the Genesis Tree. */
  genesis: number[];
  /** Mods that join the pool while a "Can roll X modifiers" rune is socketed (X in lower case). */
  unlock: Record<string, number[]>;
  corrupted: number[];
  bloodmark: number[];
  guaranteed: Array<[currency: string, mod: number]>;
}

export interface BaseDef {
  /** Item class as copied from the game. */
  c: string;
  /** Item kind, singular. */
  k: string;
  /** Index of its pool. */
  p: number;
}

/** What an essence, alloy or liquid emotion says it does. */
export interface GuaranteedInfo {
  upgradesMagic: boolean;
  crafted: boolean;
  fractured: boolean;
}

export interface Dataset {
  gameVersion: string;
  builtAt: string;
  mods: ModDef[];
  pools: Pool[];
  bases: Record<string, BaseDef>;
  guaranteed: Record<string, GuaranteedInfo>;
  /** Runes that change which mods, or how many, the item can have. */
  runes: Record<string, { line: string; kinds: string[] }>;
}

/** What an unrevealed mod came from; an item copy names neither the bone nor the Bloodvial (tag null). */
export type Unrevealed =
  | { type: "bone"; min: number; lord: string | null; altered: boolean }
  | { type: "forgemark"; min: number }
  | { type: "bloodmark"; tag: string | null };

export interface ItemMod {
  /** null: implicit, or a line of a Unique. */
  affix: Affix | null;
  name: string | null;
  lines: string[];
  fractured: boolean;
  desecrated: boolean;
  crafted: boolean;
  /** An unrevealed Desecrated mod, Forgemark or Bloodmark. */
  pending: boolean;
  source?: Unrevealed;
  def: ModDef | null;
}

export interface Item {
  rarity: Rarity;
  name: string;
  base: string;
  baseDef: BaseDef;
  ilvl: number;
  corrupted: boolean;
  sanctified: boolean;
  mirrored: boolean;
  unidentified: boolean;
  sockets: number;
  /** The lines the socketed runes give. */
  runes: string[];
  /** Corruption enchantments. */
  enchants: string[];
  mods: ItemMod[];
}
