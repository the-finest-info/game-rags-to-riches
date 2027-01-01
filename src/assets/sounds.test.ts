import { describe, expect, it } from "vitest";
import { wavOf } from "../testing/sound-folder";
import { AssetError } from "./asset-error";
import { readSounds, SAMPLE_RATE, type SoundInfo } from "./sounds";

const TEST_MAP = {
  one: { isLoop: false, group: "character" },
  two: { isLoop: true, group: "enemies" },
  opt: { isLoop: true, group: "surroundings", isOptional: true },
} as const satisfies Readonly<Record<string, SoundInfo>>;

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return new Uint8Array(buffer).buffer;
}

describe("readSounds", () => {
  it("cuts out every clip as Float32Array samples and allows an omitted optional sound", () => {
    const samples = [0.5, -0.5, 0, 0, 0.25, -0.25, 0.75];
    const wav = toArrayBuffer(wavOf(samples, SAMPLE_RATE));
    const sounds = readSounds(
      wav,
      {
        rate: SAMPLE_RATE,
        clips: {
          one: { start: 0, length: 2 },
          two: { start: 4, length: 3 },
        },
      },
      TEST_MAP,
    );

    expect(sounds.rate).toBe(SAMPLE_RATE);
    const one = sounds.clip("one");
    expect(one).toBeInstanceOf(Float32Array);
    expect(one).toHaveLength(2);
    expect(one![0]).toBeCloseTo(0.5, 3);
    expect(one![1]).toBeCloseTo(-0.5, 3);

    const two = sounds.clip("two");
    expect(two).toHaveLength(3);
    expect(two![0]).toBeCloseTo(0.25, 3);
    expect(two![2]).toBeCloseTo(0.75, 3);

    expect(sounds.clip("opt")).toBeUndefined();
  });

  it("throws an AssetError naming every missing required sound", () => {
    const wav = toArrayBuffer(wavOf([0.5, -0.5], SAMPLE_RATE));
    let message = "";
    try {
      readSounds(wav, { rate: SAMPLE_RATE, clips: {} }, TEST_MAP);
    } catch (error) {
      expect(error).toBeInstanceOf(AssetError);
      message = (error as Error).message;
    }
    expect(message).toContain("one");
    expect(message).toContain("two");
    expect(message).not.toContain("opt");
  });

  it("throws an AssetError naming clips that are empty or outside the file", () => {
    const wav = toArrayBuffer(wavOf([0.5, -0.5, 0.25, -0.25], SAMPLE_RATE));
    let message = "";
    try {
      readSounds(
        wav,
        {
          rate: SAMPLE_RATE,
          clips: {
            one: { start: 0, length: 0 },
            two: { start: 2, length: 5 },
          },
        },
        TEST_MAP,
      );
    } catch (error) {
      expect(error).toBeInstanceOf(AssetError);
      message = (error as Error).message;
    }
    expect(message).toContain("one");
    expect(message).toContain("two");
  });

  it("throws an AssetError for a file that is no valid WAV file", () => {
    const garbage = new TextEncoder().encode("not a wav file").buffer;
    expect(() =>
      readSounds(
        garbage,
        {
          rate: SAMPLE_RATE,
          clips: { one: { start: 0, length: 1 }, two: { start: 0, length: 1 } },
        },
        TEST_MAP,
      ),
    ).toThrow(AssetError);
  });

  it("throws an AssetError for a WAV file that is cut off or has another format", () => {
    const index = {
      rate: SAMPLE_RATE,
      clips: { one: { start: 0, length: 1 }, two: { start: 0, length: 1 } },
    };
    const whole = wavOf([0.5, -0.5], SAMPLE_RATE);
    const stereo = Buffer.from(whole);
    stereo.writeUInt16LE(2, 22);
    for (const file of [
      whole.subarray(0, whole.length - 1),
      whole.subarray(0, 42),
      stereo,
      wavOf([0.5, -0.5], 44_100),
    ]) {
      expect(() => readSounds(toArrayBuffer(file), index, TEST_MAP)).toThrow(
        AssetError,
      );
    }
  });
});
