// Tests for main-process code, run by the renderer's vitest so main needs no
// test dependency of its own (a lockfile change there conflicts with upstream).
import { describe, expect, it } from "vitest";

import { normalizeQuantityPrefix } from "../../../main/src/vision/ocr-text-repair";
import { escapeControlChars } from "../../../main/src/vision/ocr-json";
import { resolveOcrScriptPath, resolveOpenCvDir } from "../../../main/src/vision/asset-paths";
import { ocrErrorMessage } from "../../../main/src/shortcuts/ocr-error";
import { portraitFeature, PORTRAIT_GRID } from "../../../main/src/vision/army-portrait";
import {
  findLabels,
  labelMosaic,
  LABEL_READS,
  labelTile,
  readCount,
  readGrid,
  voteCount,
} from "../../../main/src/vision/army-grid";
import path from "path";


describe("OCR text", () => {
  it("repairs a quantity prefix read as letters", () => {
    expect(normalizeQuantityPrefix("IOX Exalted Orb")).toBe("10x Exalted Orb");
    expect(normalizeQuantityPrefix("IX Divine Orb")).toBe("1x Divine Orb");
    expect(normalizeQuantityPrefix("IOXIS")).toBe("IOXIS");
  });

  it("escapes raw control characters so JSON.parse accepts the bridge output", () => {
    const raw = '{"t":"a\u0001b"}';
    expect(JSON.parse(escapeControlChars(raw))).toEqual({ t: "a\u0001b" });
    expect(escapeControlChars('{"t":"a\\nb"}')).toBe('{"t":"a\\nb"}');
  });

  it("shortens and flattens error messages", () => {
    expect(ocrErrorMessage(new Error("a\n  b"))).toBe("a b");
    expect(ocrErrorMessage(null)).toBe("Unknown OCR error");
    const long = ocrErrorMessage("x".repeat(500));
    expect(long).toHaveLength(300);
    expect(long.endsWith("…")).toBe(true);
  });
});

describe("paths", () => {
  it("finds OpenCV beside the asar when packaged, in vendor otherwise", () => {
    expect(resolveOpenCvDir({ isPackaged: true, resourcesPath: "/r", mainDir: "/x" })).toBe(path.join("/r", "opencv"));
    expect(resolveOpenCvDir({ isPackaged: false, resourcesPath: "", mainDir: "/m/dist" })).toBe(path.resolve("/m/vendor/opencv"));
  });

  it("maps the OCR script out of app.asar, only for a whole path segment", () => {
    expect(resolveOcrScriptPath("/a/app.asar/dist")).toBe(path.join("/a/app.asar.unpacked/dist", "windows-ocr-recognize.ps1"));
    expect(resolveOcrScriptPath("/a/my-app.asar-x/dist")).toBe(path.join("/a/my-app.asar-x/dist", "windows-ocr-recognize.ps1"));
  });
});

describe("portraitFeature", () => {
  // 20x20 BGRA image: left half red, right half blue
  const W = 20;
  const data = new Uint8Array(W * W * 4);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (x < W / 2) data[i + 2] = 255;
      else data[i] = 255;
      data[i + 3] = 255;
    }
  }
  const image = { width: W, height: W, data };

  it("averages RGB over a grid, frame excluded", () => {
    const f = portraitFeature(image, { x: 0, y: 0, width: 1, height: 1 })!;
    expect(f).toHaveLength(PORTRAIT_GRID * PORTRAIT_GRID * 3);
    expect(f.slice(0, 3)).toEqual([1, 0, 0]); // top-left cell: red
    expect(f.slice(-3)).toEqual([0, 0, 1]); // bottom-right cell: blue
  });

  it("refuses a rect outside the frame or too small", () => {
    expect(portraitFeature(image, { x: 0.5, y: 0, width: 1, height: 1 })).toBeNull();
    expect(portraitFeature(image, { x: 0, y: 0, width: 0.1, height: 0.1 })).toBeNull();
  });
});

describe("army count labels", () => {
  // A 400x300 green "portrait" frame, unit 186 px (as measured in game):
  // labels 30x12 px, near-black with grey digit strokes.
  const UNIT = 186;
  const W = 400;
  const H = 300;
  function frame(labels: Array<[number, number]>) {
    const data = new Uint8Array(W * H * 4);
    const paint = (x0: number, y0: number, w: number, h: number, bgr: [number, number, number]) => {
      for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) data.set([...bgr, 255], (y * W + x) * 4);
      }
    };
    paint(0, 0, W, H, [60, 140, 40]);
    // dark speckles like the portraits' shadows, smaller than a label
    for (let i = 0; i < 40; i++) paint((i * 37) % (W - 8), (i * 53) % (H - 6), 8, 6, [10, 10, 10]);
    for (const [x, y] of labels) {
      paint(x, y, 30, 12, [15, 15, 15]);
      paint(x + 8, y + 2, 2, 8, [200, 200, 200]);
      paint(x + 16, y + 2, 6, 2, [200, 200, 200]);
    }
    return { width: W, height: H, data };
  }
  const at: Array<[number, number]> = [[40, 60], [121, 60], [202, 61], [40, 130]];
  const image = frame(at);
  const zone = { x: 0, y: 0, width: W, height: H };

  it("finds every label and nothing else", () => {
    const found = findLabels(image, zone, UNIT);
    expect(found).toHaveLength(at.length);
    for (const [x, y] of at) {
      expect(found.some((r) => Math.abs(r.x - x) <= 2 && Math.abs(r.y - y) <= 2)).toBe(true);
    }
  });

  it("ignores labels outside the zone and a zone too small for one", () => {
    expect(findLabels(image, { x: 0, y: 0, width: W, height: 100 }, UNIT)).toHaveLength(3);
    expect(findLabels(image, { x: 0, y: 0, width: 10, height: 5 }, UNIT)).toEqual([]);
  });

  it("enlarges a label", () => {
    const tile = labelTile(image, { x: 40, y: 60, width: 30, height: 12 }, 48);
    expect(tile.height).toBe(48);
    expect(tile.width).toBe(120);
  });

  it("lays labels out 4 a row, one block per read, within the OCR size limit", () => {
    const labels = Array.from({ length: 200 }, () => ({ x: 40, y: 60, width: 30, height: 12 }));
    const m = labelMosaic(image, labels);
    expect(Math.max(m.image.width, m.image.height)).toBeLessThanOrEqual(10000);
    const perLabel = (i: number) => m.cells.filter((c) => c.label === i).length;
    expect(perLabel(0)).toBe(LABEL_READS.length);
    // labels past the size limit are dropped whole, 4 at a time
    const kept = new Set(m.cells.map((c) => c.label)).size;
    expect(kept % 4).toBe(0);
    expect(kept).toBeLessThan(200);
    // a row holds labels 0..3 side by side
    const row = m.cells.filter((c) => c.y === m.cells[0].y);
    expect(row.map((c) => c.label)).toEqual([0, 1, 2, 3]);
  });

  it("reads and votes counts", () => {
    expect(readCount("47")).toBe(47);
    expect(readCount("| 47")).toBe(47);
    expect(readCount("2b_J")).toBeNull();
    expect(readCount("28_y")).toBeNull();
    expect(voteCount(["25", "28", "28"])).toEqual({ count: 28, votes: 2 });
    expect(voteCount(["39", undefined, "x"])).toEqual({ count: 39, votes: 1 });
    expect(voteCount([undefined, "?"])).toBeNull();
  });

  it("maps mosaic lines back to their label", async () => {
    const zoneF = { x: 0, y: 0, width: 1, height: 1 };
    const m = labelMosaic(image, findLabels(image, zone, UNIT));
    // reads[label][read]; the third label's reads all fail
    const reads = [["39", "39", "38"], ["36", "36", "36"], ["", "", ""], ["14", "x", "14"]];
    const words = m.cells.flatMap((c) => {
      const read = m.cells.filter((o) => o.label === c.label).indexOf(c);
      const text = reads[c.label][read];
      return text
        ? [{ text, x: (c.x + c.width / 2) / m.image.width, y: (c.y + c.height / 2) / m.image.height, width: 0, height: 0 }]
        : [];
    });
    const ocr = async () => ({ lines: [{ words }] });
    const got = await readGrid(image, zoneF, UNIT / H, ocr);
    expect(got.map((g) => [g.count, g.votes])).toEqual([
      [39, 2],
      [36, 3],
      [null, 0],
      [14, 2],
    ]);
    expect(got[0].feature).toHaveLength(108);
  });
});
