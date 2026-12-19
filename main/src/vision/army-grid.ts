import type { FractionRect, ImageData } from "./utils";
import { portraitFeature } from "./army-portrait";

// Troop counts of a Conquerors battle window. Each count is light grey text on
// a small near-black label at the bottom of its portrait. Windows OCR does not
// read them off the full frame (busy portraits, ~10 px digits), so the labels
// are found here, enlarged and read as one mosaic.
//
// Sizes are fractions of `unit`: the distance from the top of the
// "Enemy Power" line to the top of the "Required" line, which scales with the
// game's UI. Measured on a 1.0 capture.

export interface PxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const LABEL_WIDTH = 0.16;
export const LABEL_HEIGHT = 0.065;
/** The probe is this share of a label, so it fits inside one anywhere near its centre. */
const PROBE = 0.75;
/** Share of label pixels a probe needs to sit on a label. */
const MIN_FILL = 0.85;
/** Probes this close to the best one share its plateau. */
const FILL_TIE = 0.02;

/** max channel of the label background */
const DARK = 48;
/** min channel of the digits */
const INK = 120;
/** max channel spread of the (grey) digits */
const GREY = 48;

function pixel(image: ImageData, x: number, y: number): "dark" | "ink" | null {
  const i = (y * image.width + x) * 4;
  const d = image.data;
  // BGRA; alpha ignored
  const max = Math.max(d[i], d[i + 1], d[i + 2]);
  const min = Math.min(d[i], d[i + 1], d[i + 2]);
  if (max < DARK) return "dark";
  return min > INK && max - min < GREY ? "ink" : null;
}

/** Count labels inside `zone`, top to bottom then left to right. */
export function findLabels(
  image: ImageData,
  zone: PxRect,
  unit: number,
): PxRect[] {
  const x0 = Math.max(0, Math.round(zone.x));
  const y0 = Math.max(0, Math.round(zone.y));
  const w = Math.min(image.width, Math.round(zone.x + zone.width)) - x0;
  const h = Math.min(image.height, Math.round(zone.y + zone.height)) - y0;
  const labelW = unit * LABEL_WIDTH;
  const labelH = unit * LABEL_HEIGHT;
  const pw = Math.max(1, Math.round(labelW * PROBE));
  const ph = Math.max(1, Math.round(labelH * PROBE));
  if (w < pw || h < ph) return [];

  // Integral image of label pixels (dark background or grey digits).
  const stride = w + 1;
  const sum = new Uint32Array(stride * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      if (pixel(image, x0 + x, y0 + y)) row++;
      sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + row;
    }
  }

  // Probe centres that sit on a label.
  const hits: Array<{ x: number; y: number; fill: number }> = [];
  for (let y = 0; y + ph <= h; y++) {
    for (let x = 0; x + pw <= w; x++) {
      const n =
        sum[(y + ph) * stride + x + pw] -
        sum[y * stride + x + pw] -
        sum[(y + ph) * stride + x] +
        sum[y * stride + x];
      const fill = n / (pw * ph);
      if (fill >= MIN_FILL)
        hits.push({ x: x0 + x + pw / 2, y: y0 + y + ph / 2, fill });
    }
  }

  // Best first: a label is the centre of its fullest probes; every hit closer
  // than a label is the same label.
  hits.sort((a, b) => b.fill - a.fill);
  const labels: PxRect[] = [];
  const taken = new Set<number>();
  hits.forEach((best, i) => {
    if (taken.has(i)) return;
    const near = hits
      .map((hit, j) => ({ hit, j }))
      .filter(
        ({ hit, j }) =>
          !taken.has(j) &&
          Math.abs(hit.x - best.x) < labelW &&
          Math.abs(hit.y - best.y) < labelH,
      );
    near.forEach(({ j }) => taken.add(j));
    const core = near
      .filter(({ hit }) => hit.fill >= best.fill - FILL_TIE)
      .map(({ hit }) => hit);
    const cx = core.reduce((s, hit) => s + hit.x, 0) / core.length;
    const cy = core.reduce((s, hit) => s + hit.y, 0) / core.length;
    labels.push({
      x: Math.round(cx - labelW / 2),
      y: Math.round(cy - labelH / 2),
      width: Math.round(labelW),
      height: Math.round(labelH),
    });
  });

  return labels
    .filter(
      (r) =>
        r.x >= 0 &&
        r.y >= 0 &&
        r.x + r.width <= image.width &&
        r.y + r.height <= image.height,
    )
    .filter((r) => inkCount(image, r) >= 3)
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

function inkCount(image: ImageData, r: PxRect): number {
  let n = 0;
  for (let y = r.y; y < r.y + r.height; y++) {
    for (let x = r.x; x < r.x + r.width; x++)
      if (pixel(image, x, y) === "ink") n++;
  }
  return n;
}

function luma(image: ImageData, x: number, y: number): number {
  const i = (y * image.width + x) * 4;
  return (image.data[i] + image.data[i + 1] + image.data[i + 2]) / 3;
}

/** The label in grey, enlarged (bilinear) to `height` px. */
export function labelTile(
  image: ImageData,
  r: PxRect,
  height: number,
): ImageData {
  const scale = height / r.height;
  const width = Math.max(1, Math.round(r.width * scale));
  const data = new Uint8Array(width * height * 4);
  for (let ty = 0; ty < height; ty++) {
    const sy = Math.min(
      r.y + r.height - 1,
      Math.max(r.y, r.y + (ty + 0.5) / scale - 0.5),
    );
    const ya = Math.floor(sy);
    const yb = Math.min(ya + 1, r.y + r.height - 1);
    const fy = sy - ya;
    for (let tx = 0; tx < width; tx++) {
      const sx = Math.min(
        r.x + r.width - 1,
        Math.max(r.x, r.x + (tx + 0.5) / scale - 0.5),
      );
      const xa = Math.floor(sx);
      const xb = Math.min(xa + 1, r.x + r.width - 1);
      const fx = sx - xa;
      const v =
        (luma(image, xa, ya) * (1 - fx) + luma(image, xb, ya) * fx) * (1 - fy) +
        (luma(image, xa, yb) * (1 - fx) + luma(image, xb, yb) * fx) * fy;
      const i = (ty * width + tx) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round(v);
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

/** Tiles stacked top to bottom on black, `pad` px around each; tile i starts at i * stride. */
export function stackTiles(
  tiles: ImageData[],
  pad: number,
): { image: ImageData; stride: number } {
  const stride = Math.max(...tiles.map((t) => t.height)) + 2 * pad;
  const width = Math.max(...tiles.map((t) => t.width)) + 2 * pad;
  const height = stride * tiles.length;
  const data = new Uint8Array(width * height * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  tiles.forEach((t, i) => {
    for (let y = 0; y < t.height; y++) {
      const src = y * t.width * 4;
      const dst = ((i * stride + pad + y) * width + pad) * 4;
      data.set(t.data.subarray(src, src + t.width * 4), dst);
    }
  });
  return { image: { width, height, data }, stride };
}

/**
 * Each label is read at several sizes: Windows OCR misses a lone number now and
 * then, rarely the same one at two sizes. `margin` widens the crop around the
 * label, `height` is the enlarged label height in px.
 */
export const LABEL_READS = [
  { height: 64, margin: 1 },
  { height: 96, margin: 1 },
  { height: 80, margin: 1.2 },
];
const MOSAIC_PAD = 48;

function widen(r: PxRect, margin: number, image: ImageData): PxRect {
  const width = Math.min(image.width, Math.round(r.width * margin));
  const height = Math.min(image.height, Math.round(r.height * margin));
  return {
    x: Math.max(
      0,
      Math.min(image.width - width, Math.round(r.x - (width - r.width) / 2)),
    ),
    y: Math.max(
      0,
      Math.min(
        image.height - height,
        Math.round(r.y - (height - r.height) / 2),
      ),
    ),
    width,
    height,
  };
}

/** One mosaic holding every read of every label; tile i is label floor(i / LABEL_READS.length). */
export function labelMosaic(image: ImageData, labels: PxRect[]) {
  const tiles = labels.flatMap((r) =>
    LABEL_READS.map((read) =>
      labelTile(image, widen(r, read.margin, image), read.height),
    ),
  );
  return stackTiles(tiles, MOSAIC_PAD);
}

/** "47", "| 47" -> 47; anything else holding letters or two numbers -> null */
export function readCount(text: string): number | null {
  const t = text.replace(/[^0-9A-Za-z]/g, "");
  return /^\d{1,5}$/.test(t) ? Number(t) : null;
}

/** Most frequent valid read and how many reads agree; ties go to the earlier read. */
export function voteCount(
  texts: Array<string | undefined>,
): { count: number; votes: number } | null {
  const votes = new Map<number, number>();
  for (const text of texts) {
    const n = text === undefined ? null : readCount(text);
    if (n !== null) votes.set(n, (votes.get(n) ?? 0) + 1);
  }
  let best: { count: number; votes: number } | null = null;
  for (const [count, v] of votes)
    if (!best || v > best.votes) best = { count, votes: v };
  return best;
}

/** Portrait above a count label: the cell is ~0.38 unit wide, its art ~0.26 unit above the label. */
function portraitOf(label: PxRect, unit: number): PxRect {
  const width = unit * 0.38;
  return {
    x: label.x + label.width / 2 - width / 2,
    y: label.y - unit * 0.26,
    width,
    height: unit * 0.26 + label.height,
  };
}

const toFraction = (r: PxRect, image: ImageData): FractionRect => ({
  x: r.x / image.width,
  y: r.y / image.height,
  width: r.width / image.width,
  height: r.height / image.height,
});

export interface GridLabelRead {
  count: number | null;
  /** reads that agree on `count`, out of LABEL_READS.length */
  votes: number;
  /** fractions of the image */
  label: FractionRect;
  feature: number[] | null;
}

export type LinesOcr = (
  image: ImageData,
) => Promise<{ lines: Array<{ text: string; words: Array<{ y: number }> }> }>;

/**
 * Every count label in `zone` with its count and portrait feature.
 * `zone` is in fractions of the image, `unit` a fraction of its height.
 * `ocr` returns word boxes as fractions of the image it was given.
 */
export async function readGrid(
  image: ImageData,
  zone: FractionRect,
  unit: number,
  ocr: LinesOcr,
): Promise<GridLabelRead[]> {
  const unitPx = unit * image.height;
  const labels = findLabels(
    image,
    {
      x: zone.x * image.width,
      y: zone.y * image.height,
      width: zone.width * image.width,
      height: zone.height * image.height,
    },
    unitPx,
  );
  if (!labels.length) return [];
  const { image: mosaic, stride } = labelMosaic(image, labels);
  const { lines } = await ocr(mosaic);
  const texts: Array<string | undefined> = [];
  for (const line of lines) {
    if (!line.words.length) continue;
    const i = Math.floor((line.words[0].y * mosaic.height) / stride);
    texts[i] = texts[i] === undefined ? line.text : `${texts[i]} ${line.text}`;
  }
  return labels.map((label, i) => {
    const vote = voteCount(
      texts.slice(i * LABEL_READS.length, (i + 1) * LABEL_READS.length),
    );
    return {
      count: vote?.count ?? null,
      votes: vote?.votes ?? 0,
      label: toFraction(label, image),
      feature: portraitFeature(
        image,
        toFraction(portraitOf(label, unitPx), image),
      ),
    };
  });
}
