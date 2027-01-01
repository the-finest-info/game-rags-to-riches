import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { Picture } from "../../src/assets/artwork";
import { PngError, readPng, writePng } from "./png";

const SIGNATURE = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) {
    c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) {
    out[4 + i] = type.charCodeAt(i);
  }
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

interface RawPng {
  readonly width: number;
  readonly height: number;
  readonly bitDepth: number;
  readonly colourType: number;
  readonly interlace?: number;
  readonly scanlines: Uint8Array;
  readonly beforeIdat?: readonly Uint8Array[];
  readonly splitIdat?: boolean;
}

function buildPng({
  width,
  height,
  bitDepth,
  colourType,
  interlace = 0,
  scanlines,
  beforeIdat = [],
  splitIdat = false,
}: RawPng): Uint8Array {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = bitDepth;
  ihdr[9] = colourType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = interlace;

  const compressed = new Uint8Array(deflateSync(scanlines));
  const idats = splitIdat
    ? [
        chunk(
          "IDAT",
          compressed.subarray(0, Math.floor(compressed.length / 2)),
        ),
        chunk("IDAT", compressed.subarray(Math.floor(compressed.length / 2))),
      ]
    : [chunk("IDAT", compressed)];

  return concat([
    SIGNATURE,
    chunk("IHDR", ihdr),
    ...beforeIdat,
    ...idats,
    chunk("IEND", new Uint8Array(0)),
  ]);
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) {
    return a;
  }
  return pb <= pc ? b : c;
}

function filterRows(
  rows: readonly Uint8Array[],
  bpp: number,
  filters: readonly number[],
): Uint8Array {
  const out: Uint8Array[] = [];
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    const prev = y > 0 ? rows[y - 1] : new Uint8Array(row.length);
    const filter = filters[y];
    const line = new Uint8Array(1 + row.length);
    line[0] = filter;
    for (let i = 0; i < row.length; i++) {
      const x = row[i];
      const a = i >= bpp ? row[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let encoded = x;
      if (filter === 1) {
        encoded = (x - a) & 0xff;
      } else if (filter === 2) {
        encoded = (x - b) & 0xff;
      } else if (filter === 3) {
        encoded = (x - Math.floor((a + b) / 2)) & 0xff;
      } else if (filter === 4) {
        encoded = (x - paeth(a, b, c)) & 0xff;
      }
      line[1 + i] = encoded;
    }
    out.push(line);
  }
  return concat(out);
}

describe("readPng", () => {
  it("reads 8-bit RGBA with all five scanline filters and split IDAT", () => {
    const rows = [
      Uint8Array.from([10, 20, 30, 255, 40, 50, 60, 128]),
      Uint8Array.from([70, 80, 90, 0, 100, 110, 120, 255]),
      Uint8Array.from([130, 140, 150, 255, 160, 170, 180, 255]),
      Uint8Array.from([190, 200, 210, 255, 220, 230, 240, 64]),
      Uint8Array.from([15, 25, 35, 255, 245, 235, 225, 255]),
    ];
    const png = buildPng({
      width: 2,
      height: 5,
      bitDepth: 8,
      colourType: 6,
      scanlines: filterRows(rows, 4, [0, 1, 2, 3, 4]),
      splitIdat: true,
    });
    const picture = readPng(png);
    expect(picture.width).toBe(2);
    expect(picture.height).toBe(5);
    expect(picture.data).toEqual(new Uint8ClampedArray(concat(rows)));
  });

  it("reads 8-bit RGB with and without tRNS", () => {
    const scanlines = Uint8Array.from([0, 10, 20, 30, 40, 50, 60]);
    const opaque = readPng(
      buildPng({ width: 2, height: 1, bitDepth: 8, colourType: 2, scanlines }),
    );
    expect(opaque.data).toEqual(
      Uint8ClampedArray.from([10, 20, 30, 255, 40, 50, 60, 255]),
    );

    const trns = Uint8Array.from([0, 10, 0, 20, 0, 30]);
    const withAlpha = readPng(
      buildPng({
        width: 2,
        height: 1,
        bitDepth: 8,
        colourType: 2,
        scanlines,
        beforeIdat: [chunk("tRNS", trns)],
      }),
    );
    expect(withAlpha.data).toEqual(
      Uint8ClampedArray.from([10, 20, 30, 0, 40, 50, 60, 255]),
    );
  });

  it("reads 8-bit greyscale with and without tRNS, and greyscale with alpha", () => {
    const grey = readPng(
      buildPng({
        width: 2,
        height: 1,
        bitDepth: 8,
        colourType: 0,
        scanlines: Uint8Array.from([0, 12, 200]),
      }),
    );
    expect(grey.data).toEqual(
      Uint8ClampedArray.from([12, 12, 12, 255, 200, 200, 200, 255]),
    );

    const greyTrns = readPng(
      buildPng({
        width: 2,
        height: 1,
        bitDepth: 8,
        colourType: 0,
        scanlines: Uint8Array.from([0, 12, 200]),
        beforeIdat: [chunk("tRNS", Uint8Array.from([0, 12]))],
      }),
    );
    expect(greyTrns.data).toEqual(
      Uint8ClampedArray.from([12, 12, 12, 0, 200, 200, 200, 255]),
    );

    const greyAlpha = readPng(
      buildPng({
        width: 2,
        height: 1,
        bitDepth: 8,
        colourType: 4,
        scanlines: Uint8Array.from([0, 50, 0, 180, 128]),
      }),
    );
    expect(greyAlpha.data).toEqual(
      Uint8ClampedArray.from([50, 50, 50, 0, 180, 180, 180, 128]),
    );
  });

  it("reads paletted PNGs with 1, 2, 4 and 8 bits and optional tRNS", () => {
    const plte = chunk(
      "PLTE",
      Uint8Array.from([
        10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150,
      ]),
    );
    const trns = chunk("tRNS", Uint8Array.from([0, 128]));

    // 1-bit: 3 pixels -> indices 0, 1, 0 -> 0b01000000 = 0x40
    const oneBit = readPng(
      buildPng({
        width: 3,
        height: 1,
        bitDepth: 1,
        colourType: 3,
        scanlines: Uint8Array.from([0, 0x40]),
        beforeIdat: [plte, trns],
      }),
    );
    expect(oneBit.data).toEqual(
      Uint8ClampedArray.from([10, 20, 30, 0, 40, 50, 60, 128, 10, 20, 30, 0]),
    );

    // 2-bit: 3 pixels -> indices 0, 1, 2 -> 0b00011000 = 0x18
    const twoBit = readPng(
      buildPng({
        width: 3,
        height: 1,
        bitDepth: 2,
        colourType: 3,
        scanlines: Uint8Array.from([0, 0x18]),
        beforeIdat: [plte, trns],
      }),
    );
    expect(twoBit.data).toEqual(
      Uint8ClampedArray.from([10, 20, 30, 0, 40, 50, 60, 128, 70, 80, 90, 255]),
    );

    // 4-bit: 3 pixels -> indices 0, 3, 4 -> 0x03, 0x40
    const fourBit = readPng(
      buildPng({
        width: 3,
        height: 1,
        bitDepth: 4,
        colourType: 3,
        scanlines: Uint8Array.from([0, 0x03, 0x40]),
        beforeIdat: [plte],
      }),
    );
    expect(fourBit.data).toEqual(
      Uint8ClampedArray.from([
        10, 20, 30, 255, 100, 110, 120, 255, 130, 140, 150, 255,
      ]),
    );

    // 8-bit
    const eightBit = readPng(
      buildPng({
        width: 2,
        height: 1,
        bitDepth: 8,
        colourType: 3,
        scanlines: Uint8Array.from([0, 1, 2]),
        beforeIdat: [plte, trns],
      }),
    );
    expect(eightBit.data).toEqual(
      Uint8ClampedArray.from([40, 50, 60, 128, 70, 80, 90, 255]),
    );
  });

  it("ignores sRGB, gAMA, cHRM and other ancillary chunks", () => {
    const png = buildPng({
      width: 1,
      height: 1,
      bitDepth: 8,
      colourType: 6,
      scanlines: Uint8Array.from([0, 1, 2, 3, 255]),
      beforeIdat: [
        chunk("sRGB", Uint8Array.from([0])),
        chunk("gAMA", Uint8Array.from([0, 0, 177, 143])),
        chunk("cHRM", new Uint8Array(32)),
        chunk("tEXt", new TextEncoder().encode("Author\0Artist")),
      ],
    });
    expect(readPng(png).data).toEqual(Uint8ClampedArray.from([1, 2, 3, 255]));
  });

  it("refuses files with an iCCP or cICP colour profile", () => {
    for (const profile of [
      chunk("iCCP", Uint8Array.from([65, 0, 0, 120, 156, 3, 0, 0, 0, 0, 1])),
      chunk("cICP", Uint8Array.from([1, 13, 0, 1])),
    ]) {
      const png = buildPng({
        width: 1,
        height: 1,
        bitDepth: 8,
        colourType: 6,
        scanlines: Uint8Array.from([0, 1, 2, 3, 255]),
        beforeIdat: [profile],
      });
      expect(() => readPng(png)).toThrow(PngError);
    }
  });

  it("refuses interlaced, 16-bit, non-PNG and damaged files", () => {
    const interlaced = buildPng({
      width: 1,
      height: 1,
      bitDepth: 8,
      colourType: 6,
      interlace: 1,
      scanlines: Uint8Array.from([0, 1, 2, 3, 255]),
    });
    expect(() => readPng(interlaced)).toThrow(PngError);

    const sixteenBit = buildPng({
      width: 1,
      height: 1,
      bitDepth: 16,
      colourType: 6,
      scanlines: Uint8Array.from([0, 0, 1, 0, 2, 0, 3, 0, 255]),
    });
    expect(() => readPng(sixteenBit)).toThrow(PngError);

    const fourBitGrey = buildPng({
      width: 2,
      height: 1,
      bitDepth: 4,
      colourType: 0,
      scanlines: Uint8Array.from([0, 0x12]),
    });
    expect(() => readPng(fourBitGrey)).toThrow(PngError);

    expect(() => readPng(new Uint8Array([1, 2, 3, 4]))).toThrow(PngError);
    expect(() => readPng(SIGNATURE)).toThrow(PngError);

    const missingPlte = buildPng({
      width: 1,
      height: 1,
      bitDepth: 8,
      colourType: 3,
      scanlines: Uint8Array.from([0, 0]),
    });
    expect(() => readPng(missingPlte)).toThrow(PngError);
  });

  it.each([
    ["grey", 0, 1, 1],
    ["colour", 2, 3, 4],
  ])("refuses a transparency that is cut off: %s", (_, colourType, n, size) => {
    const png = buildPng({
      width: 1,
      height: 1,
      bitDepth: 8,
      colourType,
      scanlines: new Uint8Array(1 + n),
      beforeIdat: [chunk("tRNS", new Uint8Array(size))],
    });
    expect(() => readPng(png)).toThrow(PngError);
  });

  it("refuses a file that is cut off anywhere or has a changed byte", () => {
    const png = buildPng({
      width: 2,
      height: 1,
      bitDepth: 8,
      colourType: 6,
      scanlines: Uint8Array.from([0, 1, 2, 3, 255, 4, 5, 6, 255]),
    });
    for (let i = 0; i < png.length; i++) {
      expect(() => readPng(png.subarray(0, i)), `${i}`).toThrow(PngError);
      const changed = png.slice();
      changed[i] ^= 0x55;
      expect(() => readPng(changed), `${i}`).toThrow(PngError);
    }
  });
});

describe("writePng", () => {
  it("writes 8-bit RGBA that reads back to the same picture", () => {
    const picture: Picture = {
      width: 3,
      height: 2,
      data: Uint8ClampedArray.from([
        10, 20, 30, 255, 40, 50, 60, 0, 70, 80, 90, 128, 100, 110, 120, 255,
        130, 140, 150, 255, 160, 170, 180, 255,
      ]),
    };
    const encoded = writePng(picture);
    expect(encoded.subarray(0, 8)).toEqual(SIGNATURE);
    // IHDR: bit depth 8, colour type 6 (RGBA), interlace 0
    expect(encoded[24]).toBe(8);
    expect(encoded[25]).toBe(6);
    expect(encoded[28]).toBe(0);
    expect(readPng(encoded)).toEqual(picture);
  });
});
