// Built on its own as dist/game-art.mjs (build/script.mjs): an ES module,
// because the bundle decompressor (ooz-wasm) awaits its WebAssembly at the top
// level, which the CommonJS main bundle cannot hold. Main imports it on demand.
// ooz-wasm is GPL-3.0-or-later: builds that include this module are
// distributed under the GPL-3.0, with their source in this repository.
import fs from "node:fs/promises";
import path from "node:path";
import { BUNDLES_DIR, FileLoader } from "pathofexile-dat/bundles.js";
import { readPortraits, type RgbaImage } from "./game-art";

/** Portraits read from a local game install (read-only). */
export async function portraitsFromInstall(
  gameDir: string,
  names: string[],
): Promise<Map<string, RgbaImage>> {
  const loader = await FileLoader.create({
    fetchFile: async (name) =>
      await fs.readFile(path.join(gameDir, BUNDLES_DIR, name)),
  });
  return await readPortraits(loader, names);
}
