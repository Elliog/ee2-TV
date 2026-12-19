// Reads a Conquerors battle window out of a whole-window OCR. The window
// sits next to the map icon under the cursor, so nothing is calibrated: the
// "Enemy Power" line nearest the cursor anchors it, "Required" closes it,
// and the troop counts are the number words in between. Row II (top) is the
// back row, row I (bottom) the front row.

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrWord extends Box {
  text: string;
}

export interface OcrLine {
  text: string;
  words: OcrWord[];
}

export interface CountCell {
  count: number;
  row: "front" | "back";
  /** 0..3 left to right; estimated when a row has gaps */
  column: number;
  /** box of the count label */
  label: Box;
}

export interface BattleWindow {
  name: string | null;
  enemyPower: number;
  requiredPower: number | null;
  cells: CountCell[];
  /** horizontal distance between neighbouring cells, fraction of the window */
  pitch: number;
}

const ENEMY_POWER = /enemy\s*power/i;
const REQUIRED = /required/i;
const BIOME = /^biome\b/i;

function lineBox(line: OcrLine): Box {
  const x0 = Math.min(...line.words.map((w) => w.x));
  const y0 = Math.min(...line.words.map((w) => w.y));
  const x1 = Math.max(...line.words.map((w) => w.x + w.width));
  const y1 = Math.max(...line.words.map((w) => w.y + w.height));
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

const cx = (b: Box) => b.x + b.width / 2;
const cy = (b: Box) => b.y + b.height / 2;

/** "2,473" / "2 473" / "2.473" -> 2473; null when not a plain number */
export function parseCount(text: string): number | null {
  const t = text.trim().replace(/[,.\s'’]/g, "");
  if (!/^\d{1,6}$/.test(t)) return null;
  return Number(t);
}

function trailingNumber(text: string): number | null {
  const m = /(\d[\d,.\s]*)\s*$/.exec(text);
  return m ? parseCount(m[1]) : null;
}

/** Splits numbers into rows by vertical position (tolerance: half a label). */
function clusterRows(words: OcrWord[]): OcrWord[][] {
  const sorted = [...words].sort((a, b) => cy(a) - cy(b));
  const rows: OcrWord[][] = [];
  for (const w of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(cy(last[last.length - 1]) - cy(w)) < w.height * 0.6) {
      last.push(w);
    } else {
      rows.push([w]);
    }
  }
  return rows.map((r) => r.sort((a, b) => a.x - b.x));
}

export function parseBattleWindow(
  lines: OcrLine[],
  cursor: { x: number; y: number },
  /** game window width / height: boxes are fractions of each axis */
  aspect = 16 / 9,
): BattleWindow | null {
  const boxes = lines.map((l) => ({ line: l, box: lineBox(l) }));

  const anchors = boxes
    .filter((b) => ENEMY_POWER.test(b.line.text) && trailingNumber(b.line.text) !== null)
    .sort(
      (a, b) =>
        Math.hypot(cx(a.box) - cursor.x, cy(a.box) - cursor.y) -
        Math.hypot(cx(b.box) - cursor.x, cy(b.box) - cursor.y),
    );
  const anchor = anchors[0];
  if (!anchor) return null;

  const lh = anchor.box.height;
  // the same text height measured on the x axis
  const lhX = lh / aspect;
  // The battle window's horizontal span, from the anchor line's size.
  const left = cx(anchor.box) - lhX * 16;
  const right = cx(anchor.box) + lhX * 16;
  const inWindow = (b: Box) => cx(b) > left && cx(b) < right;

  const required = boxes
    .filter((b) => REQUIRED.test(b.line.text) && b.box.y > anchor.box.y && inWindow(b.box))
    .sort((a, b) => a.box.y - b.box.y)[0];
  const gridBottom = required ? required.box.y : anchor.box.y + lh * 25;

  let requiredPower: number | null = null;
  if (required) {
    const below = boxes
      .filter(
        (b) =>
          inWindow(b.box) &&
          b.box.y >= required.box.y &&
          b.box.y < required.box.y + lh * 6,
      )
      .flatMap((b) => b.line.words)
      .map((w) => parseCount(w.text))
      .filter((n): n is number => n !== null && n >= 10);
    requiredPower = below.length ? Math.max(...below) : null;
  }

  // Mission name: the line above "Biome", else the first line above the anchor.
  const above = boxes
    .filter((b) => inWindow(b.box) && b.box.y < anchor.box.y && b.box.y > anchor.box.y - lh * 14)
    .sort((a, b) => a.box.y - b.box.y);
  const biomeIdx = above.findIndex((b) => BIOME.test(b.line.text));
  const nameLine = biomeIdx > 0 ? above[biomeIdx - 1] : biomeIdx === -1 ? above[0] : null;
  const name = nameLine ? nameLine.line.text.trim() : null;

  const numbers = boxes
    .filter((b) => inWindow(b.box) && b.box.y > anchor.box.y + lh * 0.5 && b.box.y < gridBottom)
    .flatMap((b) => b.line.words)
    .filter((w) => parseCount(w.text) !== null);

  let rows = clusterRows(numbers);
  // Keep the two rows that look most like a grid row (most numbers, then lowest).
  rows = rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => b.r.length - a.r.length || b.i - a.i)
    .slice(0, 2)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.r);
  if (!rows.length) return null;

  // Roman numerals read as "1"/"11" sit to the right of a full row.
  rows = rows.map((r) => (r.length > 4 ? r.slice(0, 4) : r));

  const pitch = estimatePitch(rows, lhX);
  const gridLeft = Math.min(...rows.map((r) => cx(r[0])));
  const full = rows.find((r) => r.length === 4);
  const origin = full ? cx(full[0]) : gridLeft;

  const cells: CountCell[] = [];
  const rowNames: Array<"front" | "back"> = rows.length === 2 ? ["back", "front"] : ["front"];
  rows.forEach((r, ri) => {
    for (const w of r) {
      cells.push({
        count: parseCount(w.text)!,
        row: rowNames[ri],
        column: Math.max(0, Math.min(3, Math.round((cx(w) - origin) / pitch))),
        label: { x: w.x, y: w.y, width: w.width, height: w.height },
      });
    }
  });

  return {
    name,
    enemyPower: trailingNumber(anchor.line.text)!,
    requiredPower,
    cells,
    pitch,
  };
}

function estimatePitch(rows: OcrWord[][], lhX: number): number {
  const gaps: number[] = [];
  for (const r of rows) {
    for (let i = 1; i < r.length; i++) gaps.push(cx(r[i]) - cx(r[i - 1]));
  }
  if (!gaps.length) return lhX * 4.5;
  // Smallest gap is one column apart (a gap can span empty cells).
  const min = Math.min(...gaps);
  const ones = gaps.filter((g) => g < min * 1.5);
  return ones.reduce((a, b) => a + b, 0) / ones.length;
}

/** Portrait area of a cell: square, one pitch wide, ending at its count label. */
export function portraitRect(cell: CountCell, pitch: number, aspect = 16 / 9): Box {
  const width = pitch * 0.9;
  const height = width * aspect;
  return {
    x: cx(cell.label) - width / 2,
    y: cell.label.y + cell.label.height - height,
    width,
    height,
  };
}
