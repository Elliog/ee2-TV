import { ITEM_BY_REF } from "@/assets/data";
import { iconLookupName } from "./market";

/** Localized name and icon ("" when there is none) of a poe.ninja entry. */
export function itemByPriceName(name: string): { name: string; icon: string } {
  const ref = iconLookupName(name);
  const found =
    ITEM_BY_REF("ITEM", ref)?.[0] ??
    ITEM_BY_REF("UNIQUE", ref)?.[0] ??
    ITEM_BY_REF("GEM", ref)?.[0];
  return {
    name: found?.name ?? name,
    icon: found?.icon && found.icon !== "%NOT_FOUND%" ? found.icon : "",
  };
}
