// What the grids of the army widget share: classes, rank marks, reasons in words.
import { useI18nNs } from "@/web/i18n";
import type { Troop } from "./data";
import type { Reason } from "./matchup";

export const RANK_CLASS: Record<string, string> = {
  Veteran: "text-sky-400",
  Elite: "text-orange-300",
};
export const GRID_CLASS =
  "grid grid-cols-[1.2rem_repeat(4,minmax(0,1fr))] gap-1";
/** the count label at the bottom of a portrait, as in game */
export const COUNT_CLASS =
  "absolute bottom-0 left-1/2 -translate-x-1/2 rounded-t bg-black/80 text-center text-sm font-semibold";
export const SLOT_CLASS =
  "flex aspect-[7/6] items-center justify-center rounded-sm border border-dashed border-gray-700 p-0.5 text-center text-xs text-gray-400";
export const CORNER_CLASS =
  "absolute top-0 bg-black/70 px-1 text-xs leading-tight";

export const rankMark = (troop: Troop) =>
  troop.rank === "Regular" ? "▲" : `▲${troop.rank[0]}`;

export function useReasonText() {
  const { t } = useI18nNs("army_check");
  return (reasons: Reason[]) =>
    reasons.map((r) => t(`:reason.${r.code}`, { v: r.value ?? "" })).join(", ");
}
