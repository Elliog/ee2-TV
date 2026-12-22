import type { Dataset } from "./engine/types";

let pending: Promise<Dataset> | null = null;

/** Mods, pools and bases, built by tools/craft-data. */
export function loadCraftData(): Promise<Dataset> {
  pending ??= fetch(`${import.meta.env.BASE_URL}data/craft/craft.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`craft.json: HTTP ${r.status}`);
      return r.json() as Promise<Dataset>;
    })
    .catch((e) => {
      pending = null;
      throw e;
    });
  return pending;
}
