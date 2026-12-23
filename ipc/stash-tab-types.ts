/** A marked area of a normal tab, read on request (see stash-area.ts). */
export const AREA_TAB = "forgemarks";

/**
 * Stash tab types the stash reader recognises: the `name` of every layout in
 * main/src/vision/stash/assets/layouts.json (checked by StashReader at startup).
 */
export const FIXED_TAB_TYPES = [
  "currency",
  "fragments",
  "abyss",
  "ritual",
  "essence",
  "breach",
  "expedition",
  "delirium",
  "socketables_runes",
  "socketables_kalguuran",
  "socketables_augments",
  "socketables_soulcores",
  "socketables_idols",
] as const;

/** Every tab the Stash Value widget keeps a history of. */
export const STASH_TAB_TYPES = [...FIXED_TAB_TYPES, AREA_TAB] as const;
