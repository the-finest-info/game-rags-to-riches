import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SAMPLE_RATE, SOUNDS } from "../assets/sounds.ts";

/** Loudness of the tone and, louder, of the marks at both ends. */
export const TONE = 0.3;
export const MARK = 0.9;
/** The mark at the beginning is above 0, that at the end below. */
export const MARK_SAMPLES = 96;

/** The test tone of a sound: each has its own frequency and length. */
export function toneOf(name: string): {
  readonly frequency: number;
  /** With both marks, at SAMPLE_RATE. */
  readonly samples: number;
} {
  const index = Object.keys(SOUNDS).indexOf(name);
  return { frequency: 400 + index * 130, samples: 9_600 + index * 960 };
}

/** A WAV file with 16 bits and one channel, written without the code of the build. */
export function wavOf(samples: readonly number[], rate = SAMPLE_RATE): Buffer {
  const file = Buffer.alloc(44 + 2 * samples.length);
  file.write("RIFF", 0, "latin1");
  file.writeUInt32LE(file.length - 8, 4);
  file.write("WAVEfmt ", 8, "latin1");
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(2 * rate, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write("data", 36, "latin1");
  file.writeUInt32LE(2 * samples.length, 40);
  samples.forEach((sample, i) =>
    file.writeInt16LE(Math.round(sample * 32_767), 44 + 2 * i),
  );
  return file;
}

function testTone(name: string): number[] {
  const { frequency, samples } = toneOf(name);
  return Array.from({ length: samples }, (_, i) => {
    if (i < MARK_SAMPLES) {
      return MARK;
    }
    return i >= samples - MARK_SAMPLES
      ? -MARK
      : TONE * Math.sin((2 * Math.PI * frequency * i) / SAMPLE_RATE);
  });
}

/** Silent frames of MPEG 1 layer III with 128 kbit and 44,100 samples a second, each of 417 bytes. */
export function silentMp3(frames = 40): Buffer {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0xc4]);
  return Buffer.concat(Array.from({ length: frames }, () => frame));
}

/** Writes a valid file for each sound of the game, silent music and the credits. */
export function writeSoundFolder(folder: string): void {
  mkdirSync(join(folder, "effects"), { recursive: true });
  const credits: Record<string, { author: string; origin: string }> = {};
  const write = (file: string, content: Buffer) => {
    writeFileSync(join(folder, file), content);
    credits[file] = { author: "Project", origin: "project" };
  };
  for (const name of Object.keys(SOUNDS)) {
    write(`effects/${name}.wav`, wavOf(testTone(name)));
  }
  write("music.mp3", silentMp3());
  writeFileSync(join(folder, "credits.json"), JSON.stringify(credits));
}
