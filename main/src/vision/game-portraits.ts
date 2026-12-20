// Troop portraits for the army widget, read from the running game's own
// install (read-only) so no game art ships with the app.
import { execFile } from "child_process";
import path from "path";
import { pathToFileURL } from "url";
import { promisify } from "util";
import { nativeImage } from "electron";
import { POWERSHELL_PATH } from "./WindowsOcr";
import { unpackedPath } from "./asset-paths";

type GameArt = typeof import("./game-art-entry");

/** widget tiles are ~6rem wide */
const PORTRAIT_WIDTH = 96;

async function gameDir(): Promise<string> {
  const { stdout } = await promisify(execFile)(
    POWERSHELL_PATH,
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "(Get-Process -Name PathOfExile* -ErrorAction SilentlyContinue | Select-Object -First 1).Path",
    ],
    { windowsHide: true },
  );
  const exe = stdout.trim();
  if (!exe) throw new Error("Path of Exile 2 is not running");
  return path.dirname(exe);
}

async function load(names: string[]): Promise<Record<string, string>> {
  const art = (await import(
    pathToFileURL(unpackedPath(__dirname, "game-art.mjs")).href
  )) as GameArt;
  const images = await art.portraitsFromInstall(await gameDir(), names);
  return Object.fromEntries(
    [...images].map(([name, img]) => {
      const bgra = Buffer.from(img.data);
      for (let i = 0; i < bgra.length; i += 4) {
        [bgra[i], bgra[i + 2]] = [bgra[i + 2], bgra[i]];
      }
      const png = nativeImage
        .createFromBitmap(bgra, { width: img.width, height: img.height })
        .resize({ width: PORTRAIT_WIDTH, quality: "best" });
      return [name, png.toDataURL()];
    }),
  );
}

let cached: Promise<Record<string, string>> | null = null;

/** Portrait name -> PNG data URL, read once per run (retried after a failure). */
export async function gamePortraits(
  names: string[],
): Promise<Record<string, string>> {
  cached ??= load(names).catch((e: unknown) => {
    cached = null;
    throw e;
  });
  return await cached;
}
