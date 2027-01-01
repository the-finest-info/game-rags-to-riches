import { type SoundInfo, SOUNDS } from "../../src/assets/sounds.ts";
import type { Prepared } from "./artwork.ts";

/** Silence between two clips of sounds.wav. */
export const SILENCE_SAMPLES = 4_800;

/**
 * Checks the files of the sounds and makes sounds.wav, sounds.json (a SoundIndex) and music.mp3, which is passed
 * on unchanged. The text of a problem contains "missing", "not in the list", "format", "empty", "silent" or
 * "credits".
 */
export function prepareSounds(
  folder: string,
  sounds: Readonly<Record<string, SoundInfo>> = SOUNDS,
): Prepared {
  void [folder, sounds];
  throw new Error("not yet written");
}
