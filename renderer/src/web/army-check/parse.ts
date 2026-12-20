// Reads a Conquerors battle window out of a whole-window OCR. The window
// sits next to the map icon under the cursor, so nothing is calibrated: the
// "Enemy Power" line nearest the cursor anchors it and "Required" closes it.
// Their distance is the window's `unit`, which every other size scales with
// (measured on a 1.0 capture). The troop counts are too small for the
// whole-window OCR: main reads them from the `zone` returned here
// (main/src/vision/army-grid.ts) and gridCells places them. Row II (top) is
// the back row, row I (bottom) the front row.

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

export interface GridLabel {
  count: number | null;
  /** OCR reads that agree on `count` */
  votes: number;
  /** box of the count label */
  label: Box;
  feature: number[] | null;
}

export interface CountCell extends GridLabel {
  count: number;
  row: "front" | "back";
  /** 0..3 left to right */
  column: number;
}

export interface BattleWindow {
  name: string | null;
  enemyPower: number;
  requiredPower: number | null;
  /** the mission requires a siege weapon: it takes one of the player's row II slots */
  siege: boolean;
  /** top of the Enemy Power line, fraction of the window height */
  top: number;
  /** horizontal centre of the battle window, fraction of the window width */
  center: number;
  /** Enemy Power top -> Required top, fraction of the window height */
  unit: number;
  /** where the count labels are, fractions of the window */
  zone: Box;
}

const ENEMY_POWER = /enemy\s*power/i;
// The italic "Required:" comes out mangled ("R‚q uir‚d:", "uii?d:"): matched
// on its letters, loosely, or as the only short line ending with a colon.
const REQUIRED = /r.?quir/i;
const LABEL_LINE = /^\D{2,12}:\s*$/;
const BIOME = /^biome\b/i;
const SIEGE = /siege/i;
const RESERVE = /reserve\s*troops/i;

/** unit / "Enemy" word height, for when "Required" is not read */
const UNIT_PER_LINE = 11.6;
/** reserve panel unit / "Reserve Troops" title height (no descenders) */
const RESERVE_UNIT_PER_LINE = 16.6;
/** count labels lie this far below the Enemy Power line top, in units */
const ZONE_TOP = 0.1;
const ZONE_BOTTOM = 1;
/** half width of the label zone, in units */
const ZONE_HALF_WIDTH = 0.95;
/** labels nearer the Enemy Power top than this (units) are row II */
const ROW_SPLIT = 0.66;
/** column 0 label centre (units from the window centre) and column pitch */
const COLUMN_0 = -0.715;
const COLUMN_PITCH = 0.435;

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

const isRequired = (text: string) =>
  REQUIRED.test(text.replace(/[^a-z]/gi, "")) || LABEL_LINE.test(text.trim());

export function parseBattleWindow(
  lines: OcrLine[],
  cursor: { x: number; y: number },
  /** game window width / height: boxes are fractions of each axis */
  aspect = 16 / 9,
): BattleWindow | null {
  const boxes = lines.map((l) => ({ line: l, box: lineBox(l) }));

  const lh = (b: Box) => b.height;
  // Same text height on the x axis; the window is ~32 lines wide.
  const inWindowOf = (anchor: Box) => (b: Box) =>
    Math.abs(cx(b) - cx(anchor)) < (lh(anchor) / aspect) * 16;
  const requiredBelow = (anchor: Box) =>
    boxes
      .filter(
        (b) =>
          isRequired(b.line.text) &&
          b.box.y > anchor.y &&
          b.box.y < anchor.y + lh(anchor) * 25 &&
          inWindowOf(anchor)(b.box),
      )
      .sort((a, b) => a.box.y - b.box.y)[0];

  // Nearest to the cursor; one closed by "Required" beats one that is not
  // (the widget itself may show an "Enemy Power" line).
  const anchors = boxes
    .filter(
      (b) =>
        ENEMY_POWER.test(b.line.text) && trailingNumber(b.line.text) !== null,
    )
    .map((b) => ({ ...b, required: requiredBelow(b.box) }))
    .sort(
      (a, b) =>
        Number(!a.required) - Number(!b.required) ||
        Math.hypot(cx(a.box) - cursor.x, cy(a.box) - cursor.y) -
          Math.hypot(cx(b.box) - cursor.x, cy(b.box) - cursor.y),
    );
  const anchor = anchors[0];
  if (!anchor) return null;
  const { required } = anchor;
  const inWindow = inWindowOf(anchor.box);
  const line = lh(anchor.box);
  const top = anchor.box.y;
  // The power icon makes the line taller than its text: the first word sizes it.
  const unit = required
    ? required.box.y - top
    : anchor.line.words[0].height * UNIT_PER_LINE;

  // The first number under "Required"; it is a share of the Enemy Power
  // (2/3 on every window seen), so anything larger is another HUD number.
  const requirements = required
    ? boxes
        .filter(
          (b) =>
            inWindow(b.box) &&
            b.box.y > required.box.y &&
            b.box.y < required.box.y + line * 6,
        )
        .sort((a, b) => a.box.y - b.box.y)
    : [];
  let requiredPower: number | null = null;
  if (required) {
    const enemyPower = trailingNumber(anchor.line.text)!;
    requiredPower =
      requirements
        .map((b) => parseCount(b.line.text))
        .find((n) => n !== null && n >= 10 && n <= enemyPower) ?? null;
  }

  // Mission name: the line above "Biome", else the first line above the anchor.
  const above = boxes
    .filter(
      (b) => inWindow(b.box) && b.box.y < top && b.box.y > top - line * 14,
    )
    .sort((a, b) => a.box.y - b.box.y);
  const biomeIdx = above.findIndex((b) => BIOME.test(b.line.text));
  const nameLine =
    biomeIdx > 0 ? above[biomeIdx - 1] : biomeIdx === -1 ? above[0] : null;

  const center = cx(anchor.box);
  const halfWidth = (unit * ZONE_HALF_WIDTH) / aspect;
  return {
    name: nameLine ? nameLine.line.text.trim() : null,
    enemyPower: trailingNumber(anchor.line.text)!,
    requiredPower,
    siege: requirements.some((b) => SIEGE.test(b.line.text)),
    top,
    center,
    unit,
    zone: {
      x: center - halfWidth,
      y: top + unit * ZONE_TOP,
      width: halfWidth * 2,
      height: unit * (ZONE_BOTTOM - ZONE_TOP),
    },
  };
}

/** Row and column of each read count; one per cell, the surest read wins. */
export function gridCells(
  battle: BattleWindow,
  labels: GridLabel[],
  aspect = 16 / 9,
): CountCell[] {
  const cells = new Map<string, CountCell>();
  for (const l of labels) {
    if (l.count === null) continue;
    const row =
      (cy(l.label) - battle.top) / battle.unit < ROW_SPLIT ? "back" : "front";
    const dx = ((cx(l.label) - battle.center) * aspect) / battle.unit;
    const column = Math.max(
      0,
      Math.min(3, Math.round((dx - COLUMN_0) / COLUMN_PITCH)),
    );
    const key = `${row}${column}`;
    const seen = cells.get(key);
    if (!seen || l.votes > seen.votes)
      cells.set(key, { ...l, count: l.count, row, column });
  }
  return [...cells.values()].sort(
    (a, b) =>
      Number(a.row === "front") - Number(b.row === "front") ||
      a.column - b.column,
  );
}

/** Where the reserve tiles are: under the "Reserve Troops" title to the window bottom. */
export interface ReservePanel {
  unit: number;
  zone: Box;
}

/**
 * The reserve panel of the Conquerors army screen. It scrolls and grows with
 * the number of commanders, so only its title is relied on; whatever tiles
 * show below it are read.
 */
export function parseReserve(
  lines: OcrLine[],
  aspect = 16 / 9,
): ReservePanel | null {
  const title = lines.find((l) => RESERVE.test(l.text));
  if (!title) return null;
  const box = lineBox(title);
  const unit = box.height * RESERVE_UNIT_PER_LINE;
  const halfWidth = (unit * ZONE_HALF_WIDTH) / aspect;
  const top = box.y + box.height;
  return {
    unit,
    zone: {
      x: cx(box) - halfWidth,
      y: top,
      width: halfWidth * 2,
      height: 1 - top,
    },
  };
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

/**
 * Read labels, without the ones overlapping a better one (a dark patch beside
 * a label can read its digits too). Better: recognised, then more votes.
 */
export function distinctLabels<T extends GridLabel>(
  labels: T[],
  recognised: (l: T) => boolean,
): T[] {
  const rank = (l: T) => Number(recognised(l)) * 10 + l.votes;
  const read = labels
    .filter((l) => l.count !== null)
    .sort((a, b) => rank(b) - rank(a));
  const kept: T[] = [];
  for (const l of read)
    if (!kept.some((k) => overlaps(k.label, l.label))) kept.push(l);
  return kept.sort((a, b) => a.label.y - b.label.y || a.label.x - b.label.x);
}
