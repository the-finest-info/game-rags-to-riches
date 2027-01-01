import files from "virtual:assets";
import { readSounds, type SoundName } from "../assets/sounds";
import { playClip } from "../sound/play-clip";

/** Other than that of the file, as on many computers. */
export const RECORDING_RATE = 44_100;

/** Plays sounds as the game does, all from the beginning on, and returns the samples of one channel. Runs in the browser only. */
export async function record(
  plays: readonly { readonly name: SoundName; readonly isLoop: boolean }[],
  seconds: number,
  loudness = 1,
): Promise<number[]> {
  const response = await fetch(files.sounds);
  const sounds = readSounds(await response.arrayBuffer(), files.soundIndex);
  const context = new OfflineAudioContext(
    1,
    Math.ceil(seconds * RECORDING_RATE),
    RECORDING_RATE,
  );
  for (const { name, isLoop } of plays) {
    playClip(context, context.destination, sounds, name, loudness, isLoop);
  }
  const buffer = await context.startRendering();
  return [...buffer.getChannelData(0)];
}
