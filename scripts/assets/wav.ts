import { SAMPLE_RATE } from "../../src/assets/sounds.ts";

/** The file is no WAV file or has a format that TS-13.1 does not allow; the message contains "format". */
export class WavError extends Error {}

export interface Wave {
  readonly rate: number;
  /** One or two of the same length, each sample from -1 to 1 (that of 16 bits divided by 32,768). */
  readonly channels: readonly Float64Array[];
}

const PCM = 1;
const EXTENSIBLE = 0xfffe;
/** Behind the two bytes with the format itself, the same for every format of the extended header. */
const SUBFORMAT = "000000001000800000aa00389b71";
const RATES = [44_100, 48_000];
const HEADER_LENGTH = 44;

/** Reads the formats of TS-13.1. Throws a WavError. A file without samples has channels of the length 0. */
export function readWav(file: Uint8Array): Wave {
  const bytes = Buffer.from(file);
  const chunks = readChunks(bytes);
  const format = chunks.get("fmt ");
  const data = chunks.get("data");
  if (!format || format.length < 16 || !data) {
    throw new WavError("has the wrong format: a part of a WAV file is missing");
  }
  const channels = format.readUInt16LE(2);
  const rate = format.readUInt32LE(4);
  const blockLength = format.readUInt16LE(12);
  const bits = format.readUInt16LE(14);
  if (!isPcm(format)) {
    throw new WavError("has the wrong format: it is not uncompressed (PCM)");
  }
  if (bits !== 16 && bits !== 24) {
    throw new WavError(`has the wrong format: ${bits} bits, not 16 or 24`);
  }
  if (channels !== 1 && channels !== 2) {
    throw new WavError(
      `has the wrong format: ${channels} channels, not one or two`,
    );
  }
  if (!RATES.includes(rate)) {
    throw new WavError(
      `has the wrong format: ${rate} samples a second, not 44,100 or 48,000`,
    );
  }
  const width = bits / 8;
  if (blockLength !== channels * width || data.length % blockLength !== 0) {
    throw new WavError("has the wrong format: its samples are not complete");
  }
  const length = data.length / blockLength;
  return {
    rate,
    channels: Array.from({ length: channels }, (_, channel) =>
      Float64Array.from(
        { length },
        (_, i) =>
          data.readIntLE(i * blockLength + channel * width, width) /
          2 ** (bits - 1),
      ),
    ),
  };
}

/** The first chunk of each kind. */
function readChunks(bytes: Buffer): ReadonlyMap<string, Buffer> {
  const nameAt = (at: number) => bytes.toString("latin1", at, at + 4);
  if (nameAt(0) !== "RIFF" || nameAt(8) !== "WAVE") {
    throw new WavError("has the wrong format: it is no WAV file");
  }
  const chunks = new Map<string, Buffer>();
  for (let at = 12; at + 8 <= bytes.length;) {
    const name = nameAt(at);
    const start = at + 8;
    const end = start + bytes.readUInt32LE(at + 4);
    if (end > bytes.length) {
      // What lies behind the samples does not matter.
      if (chunks.has("data")) {
        break;
      }
      throw new WavError("has the wrong format: its end is missing");
    }
    if (!chunks.has(name)) {
      chunks.set(name, bytes.subarray(start, end));
    }
    // A chunk of an odd length is followed by a byte that does not count.
    at = end + ((end - start) % 2);
  }
  return chunks;
}

function isPcm(format: Buffer): boolean {
  const tag = format.readUInt16LE(0);
  return tag === EXTENSIBLE
    ? format.length >= 40 &&
        format.readUInt16LE(24) === PCM &&
        format.toString("hex", 26, 40) === SUBFORMAT
    : tag === PCM;
}

/** Writes one channel with 16 bits. */
export function writeWav(samples: Int16Array, rate: number): Uint8Array {
  const file = Buffer.alloc(HEADER_LENGTH + 2 * samples.length);
  file.write("RIFF", 0, "latin1");
  file.writeUInt32LE(file.length - 8, 4);
  file.write("WAVEfmt ", 8, "latin1");
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(PCM, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(2 * rate, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write("data", 36, "latin1");
  file.writeUInt32LE(2 * samples.length, 40);
  samples.forEach((sample, i) =>
    file.writeInt16LE(sample, HEADER_LENGTH + 2 * i),
  );
  return new Uint8Array(file);
}

/** One channel with SAMPLE_RATE and 16 bits. In a loop the filter takes the other end for what is beyond an edge. */
export function convert({ rate, channels }: Wave, isLoop: boolean): Int16Array {
  const [first, second] = channels;
  const mixed = second
    ? first.map((sample, i) => (sample + second[i]) / 2)
    : first;
  const samples =
    rate === SAMPLE_RATE ? mixed : resample(mixed, rate, SAMPLE_RATE, isLoop);
  return Int16Array.from(samples, (sample) =>
    Math.min(Math.max(Math.round(sample * 32_768), -32_768), 32_767),
  );
}

/** Samples on each side that the filter looks at. */
const REACH = 32;

/** Works out the samples between those of the file with a sinc filter and a Blackman window. */
function resample(
  samples: Float64Array,
  from: number,
  to: number,
  isLoop: boolean,
): Float64Array {
  const { length } = samples;
  const at = (i: number) =>
    isLoop
      ? samples[((i % length) + length) % length]
      : i >= 0 && i < length
        ? samples[i]
        : 0;
  return Float64Array.from(
    { length: Math.round((length * to) / from) },
    (_, i) => {
      const place = (i * from) / to;
      const nearest = Math.floor(place);
      let sum = 0;
      let weights = 0;
      for (let j = nearest - REACH + 1; j <= nearest + REACH; j++) {
        const weight = filterAt(place - j);
        sum += weight * at(j);
        weights += weight;
      }
      return sum / weights;
    },
  );
}

function filterAt(distance: number): number {
  if (distance === 0) {
    return 1;
  }
  const angle = Math.PI * distance;
  const part = angle / REACH;
  const window = 0.42 + 0.5 * Math.cos(part) + 0.08 * Math.cos(2 * part);
  return (Math.sin(angle) / angle) * window;
}
