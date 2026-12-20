import path from "path";

export interface OpenCvDirInput {
  isPackaged: boolean;
  /** Electron's process.resourcesPath; only read when packaged. */
  resourcesPath: string;
  /** __dirname of the main bundle: main/dist, or app.asar when packaged. */
  mainDir: string;
}

/**
 * Where the app's own copy of OpenCV (official opencv.js, main/vendor/opencv)
 * lives. Pure and electron-free: the worker thread cannot import electron, so
 * the main thread resolves this and passes it down.
 *
 * Packaged, it is an extraResource: a real file beside the asar, not inside it,
 * because OpenCV's Node path reads `fs` and `__filename` and the worker should
 * not depend on asar support. Unpackaged, `mainDir` is main/dist, so the vendored
 * folder is its sibling.
 */
export function resolveOpenCvDir(input: OpenCvDirInput): string {
  if (input.isPackaged) return path.join(input.resourcesPath, "opencv");
  return path.resolve(input.mainDir, "../vendor/opencv");
}

// Packaged builds: __dirname is inside app.asar, which Electron's patched fs can
// read but a spawned powershell.exe cannot, and electron-builder.yml used to pack
// only main.js and vision.js, so the script wasn't in installed builds at all. The
// price check worked in dev and failed in every installed build (found by the
// 2026-12-10 docs audit, not yet reproduced in an installed build). The script is
// now asarUnpack'd into app.asar.unpacked/, and this maps the asar path onto it.
// Only a whole path segment named "app.asar" is replaced: a folder such as
// "my-app.asar-stuff" must stay as it is.
export function resolveOcrScriptPath(dir: string): string {
  return unpackedPath(dir, "windows-ocr-recognize.ps1");
}

/** `file` beside the main bundle, outside the asar when packaged (asarUnpack). */
export function unpackedPath(dir: string, file: string): string {
  const unpacked = dir.replace(
    /([\\/])app\.asar(?=[\\/]|$)/,
    "$1app.asar.unpacked",
  );
  return path.join(unpacked, file);
}
