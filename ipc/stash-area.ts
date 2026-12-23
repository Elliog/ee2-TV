// The area of a normal stash tab the Stash Value widget can read, for items no special tab
// has slots for. Shared by the reader (main) and the widget's settings (renderer).

export const AREA_COLS = 6;
export const AREA_ROWS = 3;
/** Size of a normal tab's cell when the game window is 1440 px tall; it scales with it. */
export const AREA_PITCH = 70;

/** Top-left corner of the area, in game window pixels at 1440 px tall. */
export interface StashArea {
  x: number;
  y: number;
}

/** The top-left corner of a normal tab. */
export const DEFAULT_AREA: StashArea = { x: 19, y: 162 };

/** Slot key of the area's n-th cell, in reading order: "column,row". */
export function areaKey(index: number): string {
  return `${index % AREA_COLS},${Math.floor(index / AREA_COLS)}`;
}
