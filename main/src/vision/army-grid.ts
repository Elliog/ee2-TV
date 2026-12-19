import type { FractionRect, ImageData } from "./utils";
import { portraitFeature } from "./army-portrait";

// Troop counts of a Conquerors battle window or reserve panel. Each count is
// light grey text on a small near-black label at the bottom of its portrait.
// Windows OCR does not read them off the full frame (busy portraits, ~10 px
// digits), so the labels are found here, enlarged and read as one mosaic.
//
// Sizes are fractions of `unit`, which scales with the game's UI (battle:
// Enemy Power line top -> Required line top). Thresholds were measured on 1.0
// captures of a battle window and a 36-tile reserve.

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
/** A found label: share of label pixels over it, and digits in its centre. */
const LABEL_FILL = 0.85;
const CENTRE_INK = 0.035;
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

interface Hit {
  x: number;
  y: number;
  fill: number;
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
  /** pixels counted in `s` over a rect in image coordinates, clipped to the zone */
  const count = (s: Uint32Array, r: PxRect) => {
    const ax = Math.max(0, Math.min(w, r.x - x0));
    const ay = Math.max(0, Math.min(h, r.y - y0));
    const bx = Math.max(0, Math.min(w, r.x + r.width - x0));
    const by = Math.max(0, Math.min(h, r.y + r.height - y0));
    return (
      s[by * stride + bx] -
      s[ay * stride + bx] -
      s[by * stride + ax] +
      s[ay * stride + ax]
    );
  };

  // Probe centres that sit on a label.
  const hits: Hit[] = [];
  for (let y = 0; y + ph <= h; y++) {
    for (let x = 0; x + pw <= w; x++) {
      const fill =
        count(sum, { x: x0 + x, y: y0 + y, width: pw, height: ph }) / (pw * ph);
      if (fill >= MIN_FILL)
        hits.push({ x: x0 + x + pw / 2, y: y0 + y + ph / 2, fill });
    }
  }

  // Best first: a label is the centre of its fullest probes around the best
  // one. A label (in frame, holding digits) also drops every hit less than a
  // label away; a dark patch without digits drops only its own core.
  hits.sort((a, b) => b.fill - a.fill);
  const labels: PxRect[] = [];
  const taken = new Set<number>();
  const within = (a: Hit, b: Hit, dx: number, dy: number) =>
    Math.abs(a.x - b.x) < dx && Math.abs(a.y - b.y) < dy;
  hits.forEach((best, i) => {
    if (taken.has(i)) return;
    const core = hits.filter(
      (hit, j) =>
        !taken.has(j) &&
        hit.fill >= best.fill - FILL_TIE &&
        within(hit, best, labelW / 2, labelH / 2),
    );
    const cx = core.reduce((s, hit) => s + hit.x, 0) / core.length;
    const cy = core.reduce((s, hit) => s + hit.y, 0) / core.length;
    const rect = {
      x: Math.round(cx - labelW / 2),
      y: Math.round(cy - labelH / 2),
      width: Math.round(labelW),
      height: Math.round(labelH),
    };
    const isLabel =
      rect.x >= 0 &&
      rect.y >= 0 &&
      rect.x + rect.width <= image.width &&
      rect.y + rect.height <= image.height &&
      looksLikeLabel(image, rect);
    const [dx, dy] = isLabel ? [labelW, labelH] : [labelW / 2, labelH / 2];
    hits.forEach((hit, j) => {
      if (within(hit, best, dx, dy)) taken.add(j);
    });
    if (isLabel) labels.push(rect);
  });

  return labels.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Where a label's digits are: away from its edges and frame. */
function centreOf(r: PxRect): PxRect {
  return {
    x: Math.round(r.x + r.width * 0.1),
    y: Math.round(r.y + r.height * 0.2),
    width: Math.round(r.width * 0.8),
    height: Math.round(r.height * 0.6),
  };
}

/**
 * A dark label holding digits in its centre. Shadows in the portraits pass
 * the probe but hold no digits, or only a bright edge.
 */
function looksLikeLabel(image: ImageData, r: PxRect): boolean {
  let filled = 0;
  for (let y = r.y; y < r.y + r.height; y++) {
    for (let x = r.x; x < r.x + r.width; x++) if (pixel(image, x, y)) filled++;
  }
  const c = centreOf(r);
  let ink = 0;
  for (let y = c.y; y < c.y + c.height; y++) {
    for (let x = c.x; x < c.x + c.width; x++)
      if (pixel(image, x, y) === "ink") ink++;
  }
  const area = r.width * r.height;
  return filled >= LABEL_FILL * area && ink >= CENTRE_INK * area;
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

/**
 * Each label is read at several crops and sizes: Windows OCR misses a number
 * now and then, rarely the same one twice. The crop keeps the label's inner
 * width (`widthShare`) so its bright frame is not read as "1" or "|".
 */
export const LABEL_READS = [
  { height: 64, widthShare: 0.8 },
  { height: 96, widthShare: 0.85 },
  { height: 80, widthShare: 0.75 },
];
/**
 * Labels per mosaic row, side by side with no gap: Windows OCR reads a lone
 * digit only with other numbers on its line, as in the game.
 */
const LABELS_PER_ROW = 4;
const ROW_PAD = 32;
/** Windows.Media.Ocr.OcrEngine.MaxImageDimension */
const OCR_MAX_SIDE = 10000;

function inner(r: PxRect, widthShare: number): PxRect {
  const width = Math.max(1, Math.round(r.width * widthShare));
  return {
    x: Math.round(r.x + (r.width - width) / 2),
    y: r.y,
    width,
    height: r.height,
  };
}

export interface Mosaic {
  image: ImageData;
  /** each tile's cell in the mosaic: a word centred in it belongs to `label` */
  cells: Array<PxRect & { label: number }>;
}

/**
 * One block per read, LABELS_PER_ROW labels a row. Labels that would make
 * the image taller than the OCR accepts are left out (a full reserve screen
 * holds ~40).
 */
export function labelMosaic(image: ImageData, labels: PxRect[]): Mosaic {
  const rowsPerRead = (n: number) => Math.ceil(n / LABELS_PER_ROW);
  const heightFor = (n: number) =>
    LABEL_READS.reduce(
      (s, r) => s + rowsPerRead(n) * (r.height + 2 * ROW_PAD),
      0,
    );
  let n = labels.length;
  while (n > 0 && heightFor(n) > OCR_MAX_SIDE) n -= LABELS_PER_ROW;

  const blocks = LABEL_READS.map((read) =>
    labels
      .slice(0, n)
      .map((r) => labelTile(image, inner(r, read.widthShare), read.height)),
  );
  const cellWidths = blocks.map((tiles) =>
    Math.max(1, ...tiles.map((t) => t.width)),
  );
  const width = Math.min(
    OCR_MAX_SIDE,
    Math.max(...cellWidths) * LABELS_PER_ROW,
  );
  const height = heightFor(n);
  const data = new Uint8Array(width * height * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;

  const cells: Mosaic["cells"] = [];
  let top = 0;
  blocks.forEach((tiles, b) => {
    const rowHeight = LABEL_READS[b].height + 2 * ROW_PAD;
    tiles.forEach((t, i) => {
      const cell = {
        x: (i % LABELS_PER_ROW) * cellWidths[b],
        y: top + Math.floor(i / LABELS_PER_ROW) * rowHeight,
        width: cellWidths[b],
        height: rowHeight,
        label: i,
      };
      cells.push(cell);
      for (let y = 0; y < t.height; y++) {
        const src = y * t.width * 4;
        data.set(
          t.data.subarray(src, src + t.width * 4),
          ((cell.y + ROW_PAD + y) * width + cell.x) * 4,
        );
      }
    });
    top += rowsPerRead(tiles.length) * rowHeight;
  });
  return { image: { width, height, data }, cells };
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

export type WordsOcr = (image: ImageData) => Promise<{
  lines: Array<{
    words: Array<{
      text: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }>;
  }>;
}>;

/**
 * Every count label in `zone` with its count and portrait feature.
 * `zone` is in fractions of the image, `unit` a fraction of its height.
 * `ocr` returns word boxes as fractions of the image it was given.
 */
export async function readGrid(
  image: ImageData,
  zone: FractionRect,
  unit: number,
  ocr: WordsOcr,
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
  const mosaic = labelMosaic(image, labels);
  const { lines } = await ocr(mosaic.image);
  // One text per cell (one read of one label), its words in reading order.
  const texts: string[] = mosaic.cells.map(() => "");
  for (const w of lines.flatMap((l) => l.words)) {
    const x = (w.x + w.width / 2) * mosaic.image.width;
    const y = (w.y + w.height / 2) * mosaic.image.height;
    const c = mosaic.cells.findIndex(
      (c) => x >= c.x && x < c.x + c.width && y >= c.y && y < c.y + c.height,
    );
    if (c >= 0) texts[c] = `${texts[c]} ${w.text}`.trim();
  }
  const reads = (label: number) =>
    mosaic.cells.flatMap((c, i) =>
      c.label === label && texts[i] ? [texts[i]] : [],
    );
  return labels.map((label, i) => {
    const vote = voteCount(reads(i));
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
