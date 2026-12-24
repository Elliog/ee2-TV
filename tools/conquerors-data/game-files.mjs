// Reads tables from the Path of Exile 2 game files: a local install or GGG's patch CDN.

import * as fs from "node:fs/promises";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { FileLoader, BUNDLES_DIR, toCdnUrl } from "pathofexile-dat/bundles.js";
import { readDatFile, readColumn, getHeaderLength } from "pathofexile-dat/dat.js";
import { SCHEMA_URL, SCHEMA_VERSION, ValidFor } from "pathofexile-dat-schema";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export async function makeLoader({ steam, patch }) {
  if (steam) {
    return FileLoader.create({ fetchFile: (n) => fs.readFile(path.join(steam, BUNDLES_DIR, n)) });
  }
  const cacheDir = path.join(HERE, ".cache", patch);
  await fs.mkdir(cacheDir, { recursive: true });
  return FileLoader.create({
    async fetchFile(name) {
      const cached = path.join(cacheDir, name.replace(/\//g, "@"));
      try {
        return await fs.readFile(cached);
      } catch {}
      const res = await fetch(toCdnUrl(patch, name));
      if (!res.ok) throw new Error(`CDN ${res.status} for ${name}`);
      const bin = new Uint8Array(await res.arrayBuffer());
      await fs.writeFile(cached, bin);
      return bin;
    },
  });
}

const INT = { u16: [true, 2], u32: [true, 4], i16: [false, 2], i32: [false, 4], enumrow: [false, 4] };

function headersFor(schema, name, dat) {
  const sch = schema.tables.filter((s) => s.name === name).find((s) => s.validFor & ValidFor.PoE2);
  if (!sch) throw new Error(`no PoE2 schema for ${name}`);
  let offset = 0;
  const out = sch.columns.map((c) => {
    const h = {
      name: c.name,
      offset,
      type: {
        array: c.array,
        interval: c.interval,
        integer: INT[c.type] ? { unsigned: INT[c.type][0], size: INT[c.type][1] } : undefined,
        decimal: c.type === "f32" ? { size: 4 } : undefined,
        string: c.type === "string" ? {} : undefined,
        boolean: c.type === "bool" ? {} : undefined,
        key: c.type === "row" || c.type === "foreignrow" ? { foreign: c.type === "foreignrow" } : undefined,
      },
    };
    offset += getHeaderLength(h, dat);
    return h;
  });
  const extra = dat.rowLength - offset;
  if (extra < 0) {
    throw new Error(`${name}: schema row length ${offset} != file ${dat.rowLength} (schema out of date?)`);
  }
  // Usually a column a patch added at the end. One inserted earlier would shift
  // the others, which only the caller's sanity checks can tell.
  if (extra > 0) console.warn(`${name}: ${extra} bytes per row not in the schema, compare the output before using it`);
  return out;
}

/** Table reader: column by position or name, plus raw byte access for 1-byte fields. */
export async function readTable(loader, schema, name) {
  const dat = readDatFile(".datc64", await loader.getFileContents(`Data/Balance/${name}.datc64`));
  const headers = headersFor(schema, name, dat);
  const cache = new Map();
  return {
    rows: dat.rowCount,
    col(i) {
      if (!cache.has(i)) cache.set(i, readColumn(headers[i], dat));
      return cache.get(i);
    },
    named(column) {
      return this.col(headers.findIndex((h) => h.name === column));
    },
    byteAt(row, offset) {
      return dat.dataFixed[row * dat.rowLength + offset];
    },
  };
}

export async function loadSchema() {
  const schema = await (await fetch(SCHEMA_URL)).json();
  if (schema.version !== SCHEMA_VERSION) throw new Error("dat-schema format changed: update pathofexile-dat");
  return schema;
}
