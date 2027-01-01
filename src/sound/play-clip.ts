import type { SoundName, Sounds } from "../assets/sounds";

/** A loop fades in and out in this time, so that it does not click. */
export const LOOP_FADE_MS = 5;

/** A clip that plays. */
export interface Playing {
  stop(): void;
  setLoudness(loudness: number): void;
}

/** Plays one clip; all sound effects of the game go through it. Never throws; a silent one if there is nothing to play. */
export function playClip<Name extends string = SoundName>(
  context: BaseAudioContext,
  target: AudioNode,
  sounds: Sounds<Name>,
  name: Name,
  loudness: number,
  isLoop: boolean,
): Playing {
  void [context, target, sounds, name, loudness, isLoop];
  throw new Error("not yet written");
}
