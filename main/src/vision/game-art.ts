// Troop portraits from the game's own files: art/uiimages1.txt names each
// portrait's texture and rectangle, the textures are BC7. Used by the widget
// (read from the local install at runtime, see game-art-entry.ts) and by
// tools/conquerors-data (portrait features), which imports this file as is
// through Node's TypeScript stripping: erasable syntax and no imports only.

export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8Array;
}

export interface GameFiles {
  getFileContents: (path: string) => Promise<Uint8Array>;
}

/** Portrait name -> its pixels (RGBA), cropped out of its texture. */
export async function readPortraits(
  files: GameFiles,
  names: string[],
): Promise<Map<string, RgbaImage>> {
  const index = new Map<string, { file: string; rect: number[] }>();
  const list = Buffer.from(
    await files.getFileContents("art/uiimages1.txt"),
  ).toString("utf16le");
  for (const line of list.split("\n")) {
    const m = /^"([^"]+)" "([^"]+)" (\d+) (\d+) (\d+) (\d+)/.exec(line);
    if (m) index.set(m[1], { file: m[2], rect: m.slice(3).map(Number) });
  }
  const out = new Map<string, RgbaImage>();
  for (const name of names) {
    const entry = index.get(name);
    if (!entry) throw new Error(`portrait ${name} not in art/uiimages1.txt`);
    const art = decodeDds(
      await files.getFileContents(entry.file.toLowerCase()),
    );
    const [x1, y1, x2, y2] = entry.rect;
    const width = x2 - x1;
    const data = new Uint8Array(width * (y2 - y1) * 4);
    for (let y = y1; y < y2; y++) {
      data.set(
        art.data.subarray((y * art.width + x1) * 4, (y * art.width + x2) * 4),
        (y - y1) * width * 4,
      );
    }
    out.set(name, { width, height: y2 - y1, data });
  }
  return out;
}

// BC7 (BPTC) decoder, written from the Khronos Data Format Specification,
// section "BC7"; no dependency.

// mode: subsets, partition bits, rotation bits, index-selection bit,
// colour bits, alpha bits, endpoint p-bits, shared p-bits, index bits, index2 bits
const MODES = [
  [3, 4, 0, 0, 4, 0, 1, 0, 3, 0],
  [2, 6, 0, 0, 6, 0, 0, 1, 3, 0],
  [3, 6, 0, 0, 5, 0, 0, 0, 2, 0],
  [2, 6, 0, 0, 7, 0, 1, 0, 2, 0],
  [1, 0, 2, 1, 5, 6, 0, 0, 2, 3],
  [1, 0, 2, 0, 7, 8, 0, 0, 2, 2],
  [1, 0, 0, 0, 7, 7, 1, 0, 4, 0],
  [2, 6, 0, 0, 5, 5, 1, 0, 2, 0],
];

// 2-subset partitions: bit i set = pixel i in subset 1
const P2 = [
  0xcccc, 0x8888, 0xeeee, 0xecc8, 0xc880, 0xfeec, 0xfec8, 0xec80, 0xc800,
  0xffec, 0xfe80, 0xe800, 0xffe8, 0xff00, 0xfff0, 0xf000, 0xf710, 0x008e,
  0x7100, 0x08ce, 0x008c, 0x7310, 0x3100, 0x8cce, 0x088c, 0x3110, 0x6666,
  0x366c, 0x17e8, 0x0ff0, 0x718e, 0x399c, 0xaaaa, 0xf0f0, 0x5a5a, 0x33cc,
  0x3c3c, 0x55aa, 0x9696, 0xa55a, 0x73ce, 0x13c8, 0x324c, 0x3bdc, 0x6996,
  0xc33c, 0x9966, 0x0660, 0x0272, 0x04e4, 0x4e40, 0x2720, 0xc936, 0x936c,
  0x39c6, 0x639c, 0x9336, 0x9cc6, 0x817e, 0xe718, 0xccf0, 0x0fcc, 0x7744,
  0xee22,
];

// 3-subset partitions, 16 pixels each
const P3 = [
  "0011001102212222",
  "0001001122112221",
  "0000200122112211",
  "0222002200110111",
  "0000000011221122",
  "0011001100220022",
  "0022002211111111",
  "0011001122112211",
  "0000000011112222",
  "0000111111112222",
  "0000111122222222",
  "0012001200120012",
  "0112011201120112",
  "0122012201220122",
  "0011011211221222",
  "0011200122002220",
  "0001001101121122",
  "0111001120012200",
  "0000112211221122",
  "0022002200221111",
  "0111011102220222",
  "0001000122212221",
  "0000001101220122",
  "0000110022102210",
  "0122012200110000",
  "0012001211222222",
  "0110122112210110",
  "0000011012211221",
  "0022110211020022",
  "0110011020022222",
  "0011012201220011",
  "0000200022112221",
  "0000000211221222",
  "0222002200120011",
  "0011001200220222",
  "0120012001200120",
  "0000111122220000",
  "0120120120120120",
  "0120201212010120",
  "0011220011220011",
  "0011112222000011",
  "0101010122222222",
  "0000000021212121",
  "0022112200221122",
  "0022001100220011",
  "0220122102201221",
  "0101222222220101",
  "0000212121212121",
  "0101010101012222",
  "0222011102220111",
  "0002111200021112",
  "0000211221122112",
  "0222011101110222",
  "0002111211120002",
  "0110011001102222",
  "0000000021122112",
  "0110011022222222",
  "0022001100110022",
  "0022112211220022",
  "0000000000002112",
  "0002000100020001",
  "0222122202221222",
  "0101222222222222",
  "0111201122012220",
].map((s) => [...s].map(Number));

const ANCHOR2 = [
  15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 2, 8, 2,
  2, 8, 8, 15, 2, 8, 2, 2, 8, 8, 2, 2, 15, 15, 6, 8, 2, 8, 15, 15, 2, 8, 2, 2,
  2, 15, 15, 6, 6, 2, 6, 8, 15, 15, 2, 2, 15, 15, 15, 15, 15, 2, 2, 15,
];
const ANCHOR3A = [
  3, 3, 15, 15, 8, 3, 15, 15, 8, 8, 6, 6, 6, 5, 3, 3, 3, 3, 8, 15, 3, 3, 6, 10,
  5, 8, 8, 6, 8, 5, 15, 15, 8, 15, 3, 5, 6, 10, 8, 15, 15, 3, 15, 5, 15, 15, 15,
  15, 3, 15, 5, 5, 5, 8, 5, 10, 5, 10, 8, 13, 15, 12, 3, 3,
];
const ANCHOR3B = [
  15, 8, 8, 3, 15, 15, 3, 8, 15, 15, 15, 15, 15, 15, 15, 8, 15, 8, 15, 3, 15, 8,
  15, 8, 3, 15, 6, 10, 15, 15, 10, 8, 15, 3, 15, 10, 10, 8, 9, 10, 6, 15, 8, 15,
  3, 6, 6, 8, 15, 3, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 3, 15, 15, 8,
];

const WEIGHTS: Record<number, number[]> = {
  2: [0, 21, 43, 64],
  3: [0, 9, 18, 27, 37, 46, 55, 64],
  4: [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64],
};

function subsetOf(subsets: number, partition: number, pixel: number): number {
  if (subsets === 1) return 0;
  if (subsets === 2) return (P2[partition] >> pixel) & 1;
  return P3[partition][pixel];
}

function anchorsOf(subsets: number, partition: number): number[] {
  if (subsets === 1) return [0];
  if (subsets === 2) return [0, ANCHOR2[partition]];
  return [0, ANCHOR3A[partition], ANCHOR3B[partition]];
}

class Bits {
  lo: bigint;
  hi: bigint;
  pos: number;
  constructor(block: Buffer) {
    this.lo = block.readBigUInt64LE(0);
    this.hi = block.readBigUInt64LE(8);
    this.pos = 0;
  }

  read(n: number): number {
    let v = 0;
    for (let i = 0; i < n; i++, this.pos++) {
      const word = this.pos < 64 ? this.lo : this.hi;
      v |= Number((word >> BigInt(this.pos & 63)) & 1n) << i;
    }
    return v;
  }
}

const expand = (v: number, bits: number) =>
  (v << (8 - bits)) | (v >> (2 * bits - 8));
const lerp = (a: number, b: number, w: number) =>
  ((64 - w) * a + w * b + 32) >> 6;

/** One 16-byte block -> 16 RGBA pixels (row-major 4x4). */
function decodeBlock(block: Buffer): Uint8Array {
  const out = new Uint8Array(64);
  const bits = new Bits(block);
  let mode = 0;
  while (mode < 8 && bits.read(1) === 0) mode++;
  if (mode === 8) return out; // reserved: transparent black
  const [ns, pb, rb, isb, cb, ab, epb, spb, ib, ib2] = MODES[mode];
  const partition = bits.read(pb);
  const rotation = bits.read(rb);
  const indexSel = bits.read(isb);

  // endpoints[subset][end] = [r, g, b, a]
  const ep = Array.from({ length: ns }, () => [
    [0, 0, 0, 255],
    [0, 0, 0, 255],
  ]);
  for (let c = 0; c < 3; c++)
    for (let s = 0; s < ns; s++)
      for (let e = 0; e < 2; e++) ep[s][e][c] = bits.read(cb);
  if (ab)
    for (let s = 0; s < ns; s++)
      for (let e = 0; e < 2; e++) ep[s][e][3] = bits.read(ab);
  const pbits: number[][] = [];
  if (epb)
    for (let s = 0; s < ns; s++) pbits.push([bits.read(1), bits.read(1)]);
  if (spb)
    for (let s = 0; s < ns; s++) {
      const p = bits.read(1);
      pbits.push([p, p]);
    }
  for (let s = 0; s < ns; s++) {
    for (let e = 0; e < 2; e++) {
      const p = pbits.length ? pbits[s][e] : null;
      for (let c = 0; c < 3; c++) {
        ep[s][e][c] =
          p === null
            ? expand(ep[s][e][c], cb)
            : expand((ep[s][e][c] << 1) | p, cb + 1);
      }
      if (ab)
        ep[s][e][3] =
          p === null
            ? expand(ep[s][e][3], ab)
            : expand((ep[s][e][3] << 1) | p, ab + 1);
    }
  }

  const anchors = anchorsOf(ns, partition);
  const readIndices = (n: number) => {
    const idx: number[] = [];
    for (let i = 0; i < 16; i++) {
      const anchor = anchors[subsetOf(ns, partition, i)] === i;
      idx.push(bits.read(anchor ? n - 1 : n));
    }
    return idx;
  };
  const idx1 = readIndices(ib);
  const idx2 = ib2 ? readIndices(ib2) : null;

  for (let i = 0; i < 16; i++) {
    const [e0, e1] = ep[subsetOf(ns, partition, i)];
    let colorIdx = idx1[i];
    let colorBits = ib;
    let alphaIdx = idx1[i];
    let alphaBits = ib;
    if (idx2) {
      if (indexSel) {
        colorIdx = idx2[i];
        colorBits = ib2;
      } else {
        alphaIdx = idx2[i];
        alphaBits = ib2;
      }
    }
    const wc = WEIGHTS[colorBits][colorIdx];
    const wa = WEIGHTS[alphaBits][alphaIdx];
    const px = [
      lerp(e0[0], e1[0], wc),
      lerp(e0[1], e1[1], wc),
      lerp(e0[2], e1[2], wc),
      lerp(e0[3], e1[3], wa),
    ];
    if (rotation) [px[rotation - 1], px[3]] = [px[3], px[rotation - 1]];
    out.set(px, i * 4);
  }
  return out;
}

/** DDS with a DX10 header and BC7 data (mip 0 only) -> RGBA8 pixels. */
export function decodeDds(bytes: Uint8Array): RgbaImage {
  const buf = Buffer.from(bytes);
  if (buf.toString("ascii", 0, 4) !== "DDS ") throw new Error("not a DDS file");
  const height = buf.readUInt32LE(12);
  const width = buf.readUInt32LE(16);
  if (buf.toString("ascii", 84, 88) !== "DX10")
    throw new Error("DDS without a DX10 header");
  const format = buf.readUInt32LE(128);
  if (format !== 98 && format !== 99)
    throw new Error(`DXGI format ${format} is not BC7`);
  const data = new Uint8Array(width * height * 4);
  const bw = Math.ceil(width / 4);
  const bh = Math.ceil(height / 4);
  let off = 148;
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++, off += 16) {
      const px = decodeBlock(buf.subarray(off, off + 16));
      for (let i = 0; i < 16; i++) {
        const x = bx * 4 + (i & 3);
        const y = by * 4 + (i >> 2);
        if (x < width && y < height)
          data.set(px.subarray(i * 4, i * 4 + 4), (y * width + x) * 4);
      }
    }
  }
  return { width, height, data };
}
