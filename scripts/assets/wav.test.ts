import { describe, expect, it } from "vitest";
import { SAMPLE_RATE } from "../../src/assets/sounds";
import { convert, readWav, WavError, writeWav } from "./wav";

const PCM_GUID = Uint8Array.from([
  0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x10, 0x00, 0x80, 0x00, 0x00, 0xaa, 0x00,
  0x38, 0x9b, 0x71,
]);

function chunk(id: string, body: Uint8Array): Buffer {
  const pad = body.length % 2;
  const out = Buffer.alloc(8 + body.length + pad);
  out.write(id, 0, "latin1");
  out.writeUInt32LE(body.length, 4);
  out.set(body, 8);
  return out;
}

function buildRiff(chunks: readonly Buffer[]): Uint8Array {
  const total = 4 + chunks.reduce((sum, item) => sum + item.length, 0);
  const header = Buffer.alloc(12);
  header.write("RIFF", 0, "latin1");
  header.writeUInt32LE(total, 4);
  header.write("WAVE", 8, "latin1");
  return new Uint8Array(Buffer.concat([header, ...chunks]));
}

function fmtChunk(options: {
  readonly formatTag?: number;
  readonly channels: number;
  readonly rate: number;
  readonly bits: number;
  readonly extensible?: boolean;
  readonly subFormat?: Uint8Array;
}): Buffer {
  const {
    channels,
    rate,
    bits,
    extensible = false,
    formatTag = extensible ? 0xfffe : 1,
    subFormat = PCM_GUID,
  } = options;
  const blockAlign = channels * (bits / 8);
  const byteRate = rate * blockAlign;
  const body = Buffer.alloc(extensible ? 40 : 16);
  body.writeUInt16LE(formatTag, 0);
  body.writeUInt16LE(channels, 2);
  body.writeUInt32LE(rate, 4);
  body.writeUInt32LE(byteRate, 8);
  body.writeUInt16LE(blockAlign, 12);
  body.writeUInt16LE(bits, 14);
  if (extensible) {
    body.writeUInt16LE(22, 16);
    body.writeUInt16LE(bits, 18);
    body.writeUInt32LE(channels === 1 ? 4 : 3, 20);
    body.set(subFormat, 24);
  }
  return chunk("fmt ", body);
}

function encodeSamples(
  channels: readonly (readonly number[])[],
  bits: 16 | 24,
): Buffer {
  const frames = channels[0].length;
  const bytesPerSample = bits / 8;
  const out = Buffer.alloc(frames * channels.length * bytesPerSample);
  let offset = 0;
  for (let i = 0; i < frames; i++) {
    for (const channel of channels) {
      if (bits === 16) {
        out.writeInt16LE(channel[i], offset);
      } else {
        const value = channel[i];
        out[offset] = value & 0xff;
        out[offset + 1] = (value >> 8) & 0xff;
        out[offset + 2] = (value >> 16) & 0xff;
      }
      offset += bytesPerSample;
    }
  }
  return out;
}

function goertzelPower(
  samples: ArrayLike<number>,
  start: number,
  length: number,
  rate: number,
  frequency: number,
): number {
  const omega = (2 * Math.PI * frequency) / rate;
  const coeff = 2 * Math.cos(omega);
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < length; i++) {
    const s0 = samples[start + i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - coeff * s1 * s2;
}

describe("readWav and writeWav", () => {
  it.each([
    { bits: 16 as const, channels: 1, rate: 44_100 },
    { bits: 16 as const, channels: 2, rate: 44_100 },
    { bits: 16 as const, channels: 1, rate: 48_000 },
    { bits: 16 as const, channels: 2, rate: 48_000 },
    { bits: 24 as const, channels: 1, rate: 44_100 },
    { bits: 24 as const, channels: 2, rate: 44_100 },
    { bits: 24 as const, channels: 1, rate: 48_000 },
    { bits: 24 as const, channels: 2, rate: 48_000 },
  ])(
    "reads $bits-bit, $channels-channel WAV at $rate Hz",
    ({ bits, channels, rate }) => {
      const scale = bits === 16 ? 32_768 : 8_388_608;
      const max = scale - 1;
      const raw =
        channels === 1
          ? [[-scale, -scale / 2, 0, scale / 2, max]]
          : [
              [-scale, 0, max, scale / 4],
              [max, -scale / 2, -scale, -scale / 4],
            ];
      const file = buildRiff([
        fmtChunk({ channels, rate, bits }),
        chunk("data", encodeSamples(raw, bits)),
      ]);
      const wave = readWav(file);
      expect(wave.rate).toBe(rate);
      expect(wave.channels).toHaveLength(channels);
      raw.forEach((expected, c) => {
        expect(wave.channels[c]).toHaveLength(expected.length);
        expected.forEach((value, i) => {
          expect(wave.channels[c][i]).toBeCloseTo(value / scale, 10);
        });
      });
    },
  );

  it("reads WAVE_FORMAT_EXTENSIBLE headers and skips odd-length extra chunks before and after data", () => {
    const raw = [
      [-8_388_608, 4_194_304, 8_388_607],
      [8_388_607, -4_194_304, 0],
    ];
    const file = buildRiff([
      chunk("JUNK", Uint8Array.from([1, 2, 3])),
      fmtChunk({ channels: 2, rate: 48_000, bits: 24, extensible: true }),
      chunk("LIST", Uint8Array.from([10, 20, 30, 40, 50])),
      chunk("data", encodeSamples(raw, 24)),
      chunk("INFO", Uint8Array.from([99])),
    ]);
    const wave = readWav(file);
    expect(wave.rate).toBe(48_000);
    expect(wave.channels).toHaveLength(2);
    expect(wave.channels[0][0]).toBe(-1);
    expect(wave.channels[1][0]).toBeCloseTo(8_388_607 / 8_388_608, 10);
  });

  it("returns length-0 channels for an empty data chunk", () => {
    const file = buildRiff([
      fmtChunk({ channels: 1, rate: 48_000, bits: 16 }),
      chunk("data", new Uint8Array(0)),
    ]);
    const wave = readWav(file);
    expect(wave.rate).toBe(48_000);
    expect(wave.channels).toHaveLength(1);
    expect(wave.channels[0]).toHaveLength(0);
  });

  it("writes 16-bit mono WAV and reads it back identically including extremes", () => {
    const samples = Int16Array.from([
      -32_768, -12_345, -1, 0, 1, 12_345, 32_767,
    ]);
    const bytes = writeWav(samples, SAMPLE_RATE);
    const wave = readWav(bytes);
    expect(wave.rate).toBe(SAMPLE_RATE);
    expect(wave.channels).toHaveLength(1);
    expect(convert(wave, false)).toEqual(samples);
  });

  it.each([
    ["empty bytes", new Uint8Array(0)],
    ["not RIFF", new TextEncoder().encode("OggS01234567890123456789")],
    [
      "not WAVE",
      (() => {
        const b = Buffer.from(
          buildRiff([
            fmtChunk({ channels: 1, rate: 48_000, bits: 16 }),
            chunk("data", encodeSamples([[0]], 16)),
          ]),
        );
        b.write("AVI ", 8, "latin1");
        return new Uint8Array(b);
      })(),
    ],
    ["missing fmt chunk", buildRiff([chunk("data", encodeSamples([[0]], 16))])],
    [
      "missing data chunk",
      buildRiff([fmtChunk({ channels: 1, rate: 48_000, bits: 16 })]),
    ],
    [
      "IEEE float format tag",
      buildRiff([
        fmtChunk({ formatTag: 3, channels: 1, rate: 48_000, bits: 16 }),
        chunk("data", encodeSamples([[0]], 16)),
      ]),
    ],
    [
      "extensible with non-PCM subformat",
      buildRiff([
        fmtChunk({
          channels: 1,
          rate: 48_000,
          bits: 24,
          extensible: true,
          subFormat: Uint8Array.from([
            0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x10, 0x00, 0x80, 0x00, 0x00,
            0xaa, 0x00, 0x38, 0x9b, 0x71,
          ]),
        }),
        chunk("data", encodeSamples([[0]], 24)),
      ]),
    ],
    [
      "extensible with an unknown subformat that begins like PCM",
      buildRiff([
        fmtChunk({
          channels: 1,
          rate: 48_000,
          bits: 24,
          extensible: true,
          subFormat: Uint8Array.from(PCM_GUID, (byte, i) =>
            i === 15 ? 0 : byte,
          ),
        }),
        chunk("data", encodeSamples([[0]], 24)),
      ]),
    ],
    [
      "a block length that does not fit to channels and bits",
      (() => {
        const format = fmtChunk({ channels: 1, rate: 48_000, bits: 16 });
        // Behind the 8 bytes with the name and the length of the chunk.
        format.writeUInt16LE(4, 8 + 12);
        return buildRiff([format, chunk("data", new Uint8Array(8))]);
      })(),
    ],
    [
      "8-bit depth",
      buildRiff([
        fmtChunk({ channels: 1, rate: 48_000, bits: 8 }),
        chunk("data", new Uint8Array(4)),
      ]),
    ],
    [
      "32-bit depth",
      buildRiff([
        fmtChunk({ channels: 1, rate: 48_000, bits: 32 }),
        chunk("data", new Uint8Array(8)),
      ]),
    ],
    [
      "3 channels",
      buildRiff([
        fmtChunk({ channels: 3, rate: 48_000, bits: 16 }),
        chunk("data", new Uint8Array(6)),
      ]),
    ],
    [
      "22,050 Hz sample rate",
      buildRiff([
        fmtChunk({ channels: 1, rate: 22_050, bits: 16 }),
        chunk("data", encodeSamples([[0]], 16)),
      ]),
    ],
    [
      "96,000 Hz sample rate",
      buildRiff([
        fmtChunk({ channels: 1, rate: 96_000, bits: 16 }),
        chunk("data", encodeSamples([[0]], 16)),
      ]),
    ],
    [
      "truncated chunk",
      (() => {
        const full = buildRiff([
          fmtChunk({ channels: 1, rate: 48_000, bits: 16 }),
          chunk("data", encodeSamples([[100, 200, 300, 400]], 16)),
        ]);
        return full.subarray(0, full.length - 3);
      })(),
    ],
    [
      "data length not a multiple of frame size",
      buildRiff([
        fmtChunk({ channels: 1, rate: 48_000, bits: 16 }),
        chunk("data", new Uint8Array(3)),
      ]),
    ],
  ])("refuses %s with a WavError mentioning format", (_, bytes) => {
    expect(() => readWav(bytes)).toThrow(WavError);
    expect(() => readWav(bytes)).toThrow(/format/i);
  });
});

describe("convert", () => {
  it("passes 1-channel 48,000 Hz 16-bit values unchanged including extremes", () => {
    const samples = Int16Array.from([
      -32_768, -32_767, -1_000, -1, 0, 1, 1_000, 32_766, 32_767,
    ]);
    const wave = readWav(writeWav(samples, SAMPLE_RATE));
    expect(convert(wave, false)).toEqual(samples);
    expect(convert(wave, true)).toEqual(samples);
  });

  it("mixes stereo to mono by averaging both channels", () => {
    const left = Float64Array.from([0.5, -0.5, 0.25, -1]);
    const right = Float64Array.from([0.5, 0.5, 0.75, -1]);
    const mono = convert({ rate: SAMPLE_RATE, channels: [left, right] }, false);
    expect(mono).toEqual(Int16Array.from([16_384, 0, 16_384, -32_768]));
  });

  it("keeps pitch, loudness and length when converting a 44,100 Hz tone to 48,000 Hz", () => {
    const rate = 44_100;
    const length = 8_820; // 0.2 s
    const frequency = 440;
    const amplitude = 0.5;
    const channel = Float64Array.from(
      { length },
      (_, i) => amplitude * Math.sin((2 * Math.PI * frequency * i) / rate),
    );
    const out = convert({ rate, channels: [channel] }, false);

    expect(out.length).toBe(Math.round((length * SAMPLE_RATE) / rate));

    const start = 1_000;
    const window = out.length - 2_000;
    const norm = Array.from(out, (v) => v / 32_768);
    const atTarget = goertzelPower(norm, start, window, SAMPLE_RATE, frequency);
    const atWrongLow = goertzelPower(
      norm,
      start,
      window,
      SAMPLE_RATE,
      frequency - 40,
    );
    const atWrongHigh = goertzelPower(
      norm,
      start,
      window,
      SAMPLE_RATE,
      frequency + 40,
    );
    expect(atTarget).toBeGreaterThan(atWrongLow * 100);
    expect(atTarget).toBeGreaterThan(atWrongHigh * 100);

    let sumSquares = 0;
    for (let i = start; i < start + window; i++) {
      sumSquares += norm[i] * norm[i];
    }
    const rms = Math.sqrt(sumSquares / window);
    expect(rms).toBeCloseTo(amplitude / Math.SQRT2, 2);
  });

  it("takes the other end beyond the edges of a loop, and silence beyond those of a single sound", () => {
    // 147 samples become 160, so that only the first falls on one of the file.
    const channel = new Float64Array(1_470).fill(0.5);
    const wave = { rate: 44_100, channels: [channel] };

    const looped = convert(wave, true);
    const single = convert(wave, false);

    // In a loop an even signal stays even across the seam.
    expect(looped.every((value) => Math.abs(value - 16_384) < 10)).toBe(true);

    // The jump to silence makes a single sound swing near both edges, but not in the middle.
    const swing = (values: Int16Array) =>
      Math.max(...values.map((value) => Math.abs(value - 16_384)));
    expect(swing(single.subarray(0, 20))).toBeGreaterThan(400);
    expect(swing(single.subarray(-20))).toBeGreaterThan(400);
    expect(swing(single.subarray(700, 900))).toBeLessThan(10);
  });
});
