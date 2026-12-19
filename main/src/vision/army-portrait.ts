import type { FractionRect, ImageData } from "./utils";

// Grid of mean colours over a troop portrait in the Conquerors battle window.
// The renderer compares these to portraits the user has labelled, so it must
// stay cheap and stable: the frame and the count label are left out, and each
// value is a channel mean in 0..1 (RGB order).
export const PORTRAIT_GRID = 6;

export function portraitFeature(
  image: ImageData,
  rect: FractionRect,
): number[] | null {
  // Inner area only: ~12% frame on each side, bottom 30% holds the count.
  const x0 = Math.round((rect.x + rect.width * 0.12) * image.width);
  const x1 = Math.round((rect.x + rect.width * 0.88) * image.width);
  const y0 = Math.round((rect.y + rect.height * 0.1) * image.height);
  const y1 = Math.round((rect.y + rect.height * 0.7) * image.height);
  if (x0 < 0 || y0 < 0 || x1 > image.width || y1 > image.height) return null;
  if (x1 - x0 < PORTRAIT_GRID || y1 - y0 < PORTRAIT_GRID) return null;

  const out: number[] = [];
  for (let gy = 0; gy < PORTRAIT_GRID; gy++) {
    const ya = y0 + Math.floor(((y1 - y0) * gy) / PORTRAIT_GRID);
    const yb = y0 + Math.floor(((y1 - y0) * (gy + 1)) / PORTRAIT_GRID);
    for (let gx = 0; gx < PORTRAIT_GRID; gx++) {
      const xa = x0 + Math.floor(((x1 - x0) * gx) / PORTRAIT_GRID);
      const xb = x0 + Math.floor(((x1 - x0) * (gx + 1)) / PORTRAIT_GRID);
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = ya; y < yb; y++) {
        let i = (y * image.width + xa) * 4;
        for (let x = xa; x < xb; x++, i += 4) {
          // screenshots are BGRA
          b += image.data[i];
          g += image.data[i + 1];
          r += image.data[i + 2];
          n++;
        }
      }
      n = Math.max(n, 1) * 255;
      out.push(
        Math.round((r / n) * 1000) / 1000,
        Math.round((g / n) * 1000) / 1000,
        Math.round((b / n) * 1000) / 1000,
      );
    }
  }
  return out;
}
