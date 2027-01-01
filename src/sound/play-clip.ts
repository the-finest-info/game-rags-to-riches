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
  try {
    const clip = sounds.clip(name);
    return clip
      ? play(context, target, clip, sounds.rate, loudness, isLoop)
      : SILENT;
  } catch {
    return SILENT;
  }
}

const SILENT: Playing = {
  stop: () => undefined,
  setLoudness: () => undefined,
};

function play(
  context: BaseAudioContext,
  target: AudioNode,
  clip: Float32Array<ArrayBuffer>,
  rate: number,
  loudness: number,
  isLoop: boolean,
): Playing {
  const buffer = context.createBuffer(1, clip.length, rate);
  buffer.copyToChannel(clip, 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = isLoop;
  const volume = context.createGain();
  volume.gain.value = loudness;
  const fade = context.createGain();
  source.connect(fade);
  fade.connect(volume);
  volume.connect(target);

  const fadeSeconds = LOOP_FADE_MS / 1000;
  const start = context.currentTime;
  if (isLoop) {
    fade.gain.setValueAtTime(0, start);
    fade.gain.linearRampToValueAtTime(1, start + fadeSeconds);
  }
  source.start(start);

  return {
    stop: quietly(() => {
      const now = context.currentTime;
      if (!isLoop) {
        source.stop(now);
        return;
      }
      // It can be stopped before it has faded in.
      const reached = Math.min((now - start) / fadeSeconds, 1);
      fade.gain.cancelScheduledValues(now);
      fade.gain.setValueAtTime(reached, now);
      fade.gain.linearRampToValueAtTime(0, now + fadeSeconds);
      source.stop(now + fadeSeconds);
    }),
    setLoudness: quietly((value: number) => {
      volume.gain.value = value;
    }),
  };
}

/** An error of the browser costs no more than this sound. */
function quietly<T extends unknown[]>(
  action: (...values: T) => void,
): (...values: T) => void {
  return (...values) => {
    try {
      action(...values);
    } catch {
      // The game goes on.
    }
  };
}
