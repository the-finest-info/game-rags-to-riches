import { crc32, deflateSync, inflateSync } from "node:zlib";
import type { Picture } from "../../src/assets/artwork.ts";

/** The file is no PNG file or has a format that TS-3.1 does not allow; the message says what is wrong. */
export class PngError extends Error {}

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const GREY = 0;
const RGB = 2;
const PALETTE = 3;
const GREY_ALPHA = 4;
const RGB_ALPHA = 6;

/** Number of values of a pixel for each type of colour. */
const CHANNELS: Readonly<Record<number, number | undefined>> = {
  [GREY]: 1,
  [RGB]: 3,
  [PALETTE]: 1,
  [GREY_ALPHA]: 2,
  [RGB_ALPHA]: 4,
};

interface Header {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly type: number;
  readonly channels: number;
}

/** Reads the formats of TS-3.1. Half transparent pixels are read as they are. Throws a PngError. */
export function readPng(file: Uint8Array): Picture {
  const chunks = readChunks(Buffer.from(file));
  const header = readHeader(chunks.get("IHDR"));
  if (chunks.has("iCCP") || chunks.has("cICP")) {
    throw new PngError("has a colour profile; save it without one");
  }
  const rows = unfilter(unpack(chunks.get("IDAT"), header), header);
  return toPicture(rows, header, chunks.get("PLTE"), chunks.get("tRNS"));
}

/** The content of each kind of chunk; that of several IDAT chunks is joined. */
function readChunks(bytes: Buffer): ReadonlyMap<string, Buffer> {
  if (!bytes.subarray(0, SIGNATURE.length).equals(SIGNATURE)) {
    throw new PngError("is no PNG file");
  }
  const chunks = new Map<string, Buffer>();
  let offset = SIGNATURE.length;
  while (!chunks.has("IEND")) {
    if (offset + 12 > bytes.length) {
      throw new PngError("is damaged: its end is missing");
    }
    const end = offset + 8 + bytes.readUInt32BE(offset);
    if (end + 4 > bytes.length) {
      throw new PngError("is damaged: its end is missing");
    }
    if (crc32(bytes.subarray(offset + 4, end)) !== bytes.readUInt32BE(end)) {
      throw new PngError("is damaged: a checksum is wrong");
    }
    const type = bytes.toString("latin1", offset + 4, offset + 8);
    const before = chunks.get(type);
    const content = bytes.subarray(offset + 8, end);
    chunks.set(
      type,
      type === "IDAT" && before ? Buffer.concat([before, content]) : content,
    );
    offset = end + 4;
  }
  return chunks;
}

function readHeader(content: Buffer | undefined): Header {
  if (content?.length !== 13) {
    throw new PngError("is damaged: its header is missing");
  }
  const width = content.readUInt32BE(0);
  const height = content.readUInt32BE(4);
  const [depth, type, , , interlaced] = content.subarray(8);
  const channels = CHANNELS[type];
  if (width === 0 || height === 0 || channels === undefined) {
    throw new PngError("is damaged: its header is wrong");
  }
  const isAllowed =
    depth === 8 || (type === PALETTE && [1, 2, 4].includes(depth));
  if (!isAllowed) {
    throw new PngError(`has ${depth} bits for each value instead of 8`);
  }
  if (interlaced !== 0) {
    throw new PngError("is interlaced; save it without interlacing");
  }
  return { width, height, depth, type, channels };
}

/** Bytes of a row without the one for its filter. */
function rowLength({ width, depth, channels }: Header): number {
  return Math.ceil((width * depth * channels) / 8);
}

function unpack(content: Buffer | undefined, header: Header): Buffer {
  const expected = header.height * (rowLength(header) + 1);
  let bytes: Buffer;
  try {
    // The limit keeps a damaged file from filling the memory.
    bytes = inflateSync(content ?? Buffer.alloc(0), {
      maxOutputLength: expected,
    });
  } catch {
    throw new PngError("is damaged: its pixels cannot be read");
  }
  if (bytes.length !== expected) {
    throw new PngError("is damaged: pixels are missing");
  }
  return bytes;
}

/** Each byte is stored as its difference to a neighbour that the filter of the row names. */
function unfilter(bytes: Buffer, header: Header): Buffer {
  const length = rowLength(header);
  const step = Math.max(1, (header.depth * header.channels) / 8);
  const rows = Buffer.alloc(header.height * length);
  for (let y = 0; y < header.height; y++) {
    const start = y * (length + 1) + 1;
    const filter = bytes[start - 1];
    if (filter === 0) {
      rows.set(bytes.subarray(start, start + length), y * length);
      continue;
    }
    for (let x = 0; x < length; x++) {
      const at = y * length + x;
      const left = x >= step ? rows[at - step] : 0;
      const above = y > 0 ? rows[at - length] : 0;
      const corner = x >= step && y > 0 ? rows[at - length - step] : 0;
      rows[at] = bytes[start + x] + predict(filter, left, above, corner);
    }
  }
  return rows;
}

function predict(
  filter: number,
  left: number,
  above: number,
  corner: number,
): number {
  switch (filter) {
    case 1:
      return left;
    case 2:
      return above;
    case 3:
      return Math.floor((left + above) / 2);
    case 4: {
      const guess = left + above - corner;
      const [toLeft, toAbove, toCorner] = [left, above, corner].map((value) =>
        Math.abs(guess - value),
      );
      if (toLeft <= toAbove && toLeft <= toCorner) {
        return left;
      }
      return toAbove <= toCorner ? above : corner;
    }
    default:
      throw new PngError("is damaged: an unknown filter");
  }
}

function toPicture(
  rows: Buffer,
  header: Header,
  palette: Buffer | undefined,
  transparency: Buffer | undefined,
): Picture {
  const { width, height, depth, type, channels } = header;
  if (type === RGB_ALPHA) {
    return { width, height, data: new Uint8ClampedArray(rows) };
  }
  const length = rowLength(header);
  const data = new Uint8ClampedArray(4 * width * height);
  const clear =
    transparency && (type === GREY || type === RGB)
      ? readClearColour(transparency, channels)
      : undefined;

  const colourAt = (x: number, y: number): readonly number[] => {
    if (type === PALETTE) {
      const byte = rows[y * length + Math.floor((x * depth) / 8)];
      const shift = 8 - depth - ((x * depth) % 8);
      const entry = (byte >> shift) & (2 ** depth - 1);
      if (!palette || 3 * entry + 3 > palette.length) {
        throw new PngError("is damaged: a colour is not in its palette");
      }
      return [
        ...palette.subarray(3 * entry, 3 * entry + 3),
        transparency?.[entry] ?? 255,
      ];
    }
    const start = y * length + x * channels;
    const values = [...rows.subarray(start, start + channels)];
    const alpha =
      type === GREY_ALPHA
        ? values[channels - 1]
        : clear?.every((value, i) => value === values[i])
          ? 0
          : 255;
    const [red, green, blue] = values;
    return type === GREY || type === GREY_ALPHA
      ? [red, red, red, alpha]
      : [red, green, blue, alpha];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set(colourAt(x, y), 4 * (y * width + x));
    }
  }
  return { width, height, data };
}

/** The one colour that is transparent in a file without alpha; each value has two bytes. */
function readClearColour(content: Buffer, channels: number): number[] {
  if (content.length !== 2 * channels) {
    throw new PngError("is damaged: its transparency is wrong");
  }
  return Array.from({ length: channels }, (_, i) =>
    content.readUInt16BE(2 * i),
  );
}

/** Writes red, green, blue and alpha with 8 bits each. */
export function writePng({ width, height, data }: Picture): Uint8Array {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, RGB_ALPHA], 8);
  // Every row begins with its filter; 0 is none.
  const rows = Buffer.alloc(height * (4 * width + 1));
  for (let y = 0; y < height; y++) {
    rows.set(
      data.subarray(4 * width * y, 4 * width * (y + 1)),
      y * (4 * width + 1) + 1,
    );
  }
  const file = Buffer.concat([
    SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return new Uint8Array(file);
}

function chunk(type: string, content: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), content]);
  const [length, checksum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(content.length);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}
