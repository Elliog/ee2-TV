// Finds the cells of a marked area of a normal stash tab. A normal tab has nothing of its own
// to recognise it by, so the player marks where the area is; the mark is then snapped to the
// thin lines drawn between cells, which also tell a covered cell from a visible one.
import type { ImageData } from "../utils";
import {
  AREA_COLS,
  AREA_PITCH,
  AREA_ROWS,
  type StashArea,
} from "../../../../ipc/stash-area";

/** How far off the mark may be, at 1440 px: under half a cell, so it can't snap to the next. */
const SNAP = 34;
/** Pixels between a line and the cell background compared with it, at 1440 px. */
const LINE_GAP = 4;
/** How much brighter than the background on both sides a line's pixels are. */
const MIN_CONTRAST = 6;
/** Share of each line around a cell that must show for the cell to count as visible. */
const MIN_LINE_SHARE = 0.5;

export interface AreaCell {
  /** cell corner, in layout coordinates (at 1440 px) */
  x: number;
  y: number;
  visible: boolean;
}

/** The area's cells in reading order, or null when no stash grid is where it was marked. */
export function findAreaCells(
  image: ImageData,
  area: StashArea,
  scale: number,
): AreaCell[] | null {
  const pitch = AREA_PITCH * scale;
  const gap = Math.max(2, Math.round(LINE_GAP * scale));
  const { data, width, height } = image;

  /** Share of the pixels from `from` to `to` along a line that stand out from both sides. */
  const lineShare = (
    vertical: boolean,
    at: number,
    from: number,
    to: number,
  ) => {
    const p = Math.floor(at);
    const [a, b] = [Math.round(from), Math.round(to)];
    const size = vertical ? width : height;
    if (p < gap || p + gap >= size || a < 0) return 0;
    if (b > (vertical ? height : width)) return 0;
    const step = (vertical ? 1 : width) * 4;
    const along = (vertical ? width : 1) * 4;
    const start = p * step + a * along;
    const gray = (i: number) => (data[i] + data[i + 1] + data[i + 2]) / 3;
    let hits = 0;
    for (let k = 0, i = start; k < b - a; k++, i += along) {
      const sides = Math.max(gray(i - gap * step), gray(i + gap * step));
      if (gray(i) - sides >= MIN_CONTRAST) hits++;
    }
    return hits / (b - a);
  };

  /** Where the first line's cell starts, near `guess`: the middle of the best positions. */
  const snap = (
    vertical: boolean,
    guess: number,
    across: number,
    lines: number,
    span: number,
  ) => {
    let best = 0;
    let at: number[] = [];
    for (let d = -SNAP * scale; d <= SNAP * scale; d += 0.5) {
      let share = 0;
      for (let i = 1; i <= lines; i++) {
        share += lineShare(
          vertical,
          guess + d + i * pitch,
          across,
          across + span * pitch,
        );
      }
      if (share > best) [best, at] = [share, []];
      if (share === best) at.push(guess + d);
    }
    return best ? (at[0] + at[at.length - 1]) / 2 : guess;
  };

  const guessY = area.y * scale;
  const x0 = snap(true, area.x * scale, guessY, AREA_COLS, AREA_ROWS);
  const y0 = snap(false, guessY, x0, AREA_ROWS, AREA_COLS);

  const cells: AreaCell[] = [];
  for (let row = 0; row < AREA_ROWS; row++) {
    for (let col = 0; col < AREA_COLS; col++) {
      const x = x0 + col * pitch;
      const y = y0 + row * pitch;
      const lines = [
        lineShare(true, x + pitch, y, y + pitch),
        lineShare(false, y + pitch, x, x + pitch),
      ];
      // the tab's outer edge has no such line
      if (col) lines.push(lineShare(true, x, y, y + pitch));
      if (row) lines.push(lineShare(false, y, x, x + pitch));
      cells.push({
        x: x / scale,
        y: y / scale,
        visible: Math.min(...lines) >= MIN_LINE_SHARE,
      });
    }
  }
  return cells.filter((c) => c.visible).length * 2 >= cells.length
    ? cells
    : null;
}
