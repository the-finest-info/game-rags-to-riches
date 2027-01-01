import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  SAMPLE_RATE,
  type SoundIndex,
  type SoundInfo,
  SOUNDS,
} from "../../src/assets/sounds.ts";
import {
  creditProblems,
  CREDITS,
  filesIn,
  type Prepared,
  type Problem,
} from "./folder.ts";
import { isMp3 } from "./mp3.ts";
import { convert, readWav, WavError, writeWav } from "./wav.ts";

/** Silence between two clips of sounds.wav. */
export const SILENCE_SAMPLES = 4_800;

const MUSIC = "music.mp3";
const OTHER_FILES: readonly string[] = ["README.md", CREDITS];

/**
 * Checks the files of the sounds and makes sounds.wav, sounds.json (a SoundIndex) and music.mp3, which is passed
 * on unchanged. The text of a problem contains "missing", "not in the list", "format", "empty", "silent" or
 * "credits".
 */
export function prepareSounds(
  folder: string,
  sounds: Readonly<Record<string, SoundInfo>> = SOUNDS,
): Prepared {
  const found = filesIn(folder);
  const problems: Problem[] = [];
  const read = (file: string) =>
    new Uint8Array(readFileSync(join(folder, file)));

  const clips = new Map<string, Int16Array>();
  for (const [name, { isLoop, isOptional }] of Object.entries(sounds)) {
    const file = pathOf(name);
    if (!found.includes(file)) {
      if (!isOptional) {
        problems.push({ file, text: "is missing" });
      }
      continue;
    }
    try {
      const clip = convert(readWav(read(file)), isLoop);
      clips.set(name, clip);
      if (clip.length === 0) {
        problems.push({ file, text: "is empty" });
      } else if (clip.every((sample) => sample === 0)) {
        problems.push({ file, text: "is completely silent" });
      }
    } catch (error) {
      if (!(error instanceof WavError)) {
        throw error;
      }
      problems.push({ file, text: error.message });
    }
  }

  const music = found.includes(MUSIC) ? read(MUSIC) : undefined;
  if (!music) {
    problems.push({ file: MUSIC, text: "is missing" });
  } else if (!isMp3(music)) {
    const text = "has the wrong format: it does not begin like an MP3 file";
    problems.push({ file: MUSIC, text });
  }

  const expected = [...Object.keys(sounds).map(pathOf), MUSIC];
  for (const file of found) {
    if (!expected.includes(file) && !OTHER_FILES.includes(file)) {
      problems.push({ file, text: "is not in the list of the sounds" });
    }
  }
  const delivered = expected.filter((file) => found.includes(file));
  problems.push(...creditProblems(folder, delivered));
  if (problems.length > 0 || !music) {
    return { files: new Map(), problems };
  }

  const { samples, index } = inOneFile(clips);
  return {
    files: new Map([
      ["sounds.wav", writeWav(samples, SAMPLE_RATE)],
      ["sounds.json", new TextEncoder().encode(JSON.stringify(index))],
      [MUSIC, music],
    ]),
    problems,
  };
}

function pathOf(name: string): string {
  return `effects/${name}.wav`;
}

/** Puts the clips one behind the other with silence between them. */
function inOneFile(clips: ReadonlyMap<string, Int16Array>): {
  samples: Int16Array;
  index: SoundIndex<string>;
} {
  const places: Record<string, { start: number; length: number }> = {};
  let end = 0;
  for (const [name, { length }] of clips) {
    const start = end === 0 ? 0 : end + SILENCE_SAMPLES;
    places[name] = { start, length };
    end = start + length;
  }
  const samples = new Int16Array(end);
  for (const [name, clip] of clips) {
    samples.set(clip, places[name].start);
  }
  return { samples, index: { rate: SAMPLE_RATE, clips: places } };
}
