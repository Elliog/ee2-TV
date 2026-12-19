// Tests for main-process code, run by the renderer's vitest so main needs no
// test dependency of its own (a lockfile change there conflicts with upstream).
import { describe, expect, it, vi } from "vitest";

import { normalizeQuantityPrefix } from "../../../main/src/vision/ocr-text-repair";
import { escapeControlChars } from "../../../main/src/vision/ocr-json";
import { resolveOpenCvDir } from "../../../main/src/vision/opencv-path";
import { ocrErrorMessage } from "../../../main/src/shortcuts/ocr-error";
import { portraitFeature, PORTRAIT_GRID } from "../../../main/src/vision/army-portrait";
import { resolveOcrScriptPath } from "../../../main/src/vision/WindowsOcr";
import path from "path";

vi.mock("electron", () => ({ nativeImage: {} }));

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
