import { shallowRef } from "vue";
import type { Dataset } from "./engine/types";

/** Currency or omen -> what it does, in the game's words. */
type Effects = Record<string, string>;

export const effects = shallowRef<Effects>({});
let pending: Promise<Dataset> | null = null;

async function load<T>(file: string): Promise<T> {
  const r = await fetch(`${import.meta.env.BASE_URL}data/craft/${file}`);
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  return r.json();
}

/** Mods, pools, bases and currency texts, built by tools/craft-data. */
export function loadCraftData(): Promise<Dataset> {
  pending ??= Promise.all([
    load<Dataset>("craft.json"),
    load<Effects>("effects.json"),
  ])
    .then(([ds, texts]) => {
      effects.value = texts;
      return ds;
    })
    .catch((e) => {
      pending = null;
      throw e;
    });
  return pending;
}
