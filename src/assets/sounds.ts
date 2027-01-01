import { AssetError } from "./asset-error.ts";

/** The group of the configuration that decides the loudness, e.g. "character" for sound.characterPercent. */
export type SoundGroup = "character" | "surroundings" | "enemies";

export interface SoundInfo {
  readonly isLoop: boolean;
  readonly group: SoundGroup;
  /** The game can be built without its file. */
  readonly isOptional?: boolean;
}

/** The sound map: the sound effect x is the file sound/effects/x.wav (TS-13.1). */
export const SOUNDS = {
  steps: { isLoop: true, group: "character" },
  "go-in": { isLoop: false, group: "character" },
  "come-out": { isLoop: false, group: "character" },
  "no-money": { isLoop: false, group: "character" },
  drunk: { isLoop: false, group: "character" },
  unshaved: { isLoop: false, group: "character" },
  "dog-angry": { isLoop: true, group: "character" },
  "dog-happy": { isLoop: false, group: "character" },
  "robber-chase": { isLoop: true, group: "enemies" },
  "police-chase": { isLoop: true, group: "enemies" },
  "tax-collector-chase": { isLoop: true, group: "enemies" },
  "robber-steps": { isLoop: true, group: "enemies" },
  "police-steps": { isLoop: true, group: "enemies" },
  "tax-collector-steps": { isLoop: true, group: "enemies" },
  "robber-runs": { isLoop: false, group: "enemies" },
  "police-runs": { isLoop: false, group: "enemies" },
  "tax-collector-runs": { isLoop: false, group: "enemies" },
  "robber-catches": { isLoop: false, group: "enemies" },
  "police-catches": { isLoop: false, group: "enemies" },
  "tax-collector-catches": { isLoop: false, group: "enemies" },
  murmur: { isLoop: true, group: "surroundings" },
  "pedestrian-steps": { isLoop: true, group: "surroundings" },
  wind: { isLoop: true, group: "surroundings" },
  subway: { isLoop: true, group: "surroundings" },
  bar: { isLoop: true, group: "surroundings", isOptional: true },
  "music-hall": { isLoop: true, group: "surroundings", isOptional: true },
  "game-over": { isLoop: false, group: "character" },
  fanfare: { isLoop: false, group: "character" },
} as const satisfies Readonly<Record<string, SoundInfo>>;

export type SoundName = keyof typeof SOUNDS;

/** Samples a second in sounds.wav. */
export const SAMPLE_RATE = 48_000;

/** sounds.json; start and length are in samples. Generic for tests with a map of their own. */
export interface SoundIndex<Name extends string = SoundName> {
  readonly rate: number;
  readonly clips: Readonly<
    Partial<Record<Name, { readonly start: number; readonly length: number }>>
  >;
}

export interface Sounds<Name extends string = SoundName> {
  readonly rate: number;
  /** The samples from -1 to 1; undefined if the sound is optional and was left out. */
  clip(name: Name): Float32Array<ArrayBuffer> | undefined;
}

/**
 * Cuts the clips out of sounds.wav (16 bits, one channel). Throws an AssetError that names every sound that is
 * missing and not optional, and every clip that is empty or not completely inside the file.
 */
export function readSounds(file: ArrayBuffer, index: SoundIndex): Sounds;
export function readSounds<Name extends string>(
  file: ArrayBuffer,
  index: SoundIndex<Name>,
  sounds: Readonly<Record<Name, SoundInfo>>,
): Sounds<Name>;
export function readSounds(
  file: ArrayBuffer,
  { rate, clips }: SoundIndex<string>,
  sounds: Readonly<Record<string, SoundInfo>> = SOUNDS,
): Sounds<string> {
  const samples = readSamples(file, rate);
  const problems: string[] = [];
  const cut = new Map<string, Float32Array<ArrayBuffer>>();
  for (const [name, { isOptional }] of Object.entries(sounds)) {
    const place = clips[name];
    if (!place) {
      if (!isOptional) {
        problems.push(`the sound ${name} is missing`);
      }
      continue;
    }
    const { start, length } = place;
    if (!(start >= 0 && length > 0 && start + length <= samples.length)) {
      problems.push(`the sound ${name} is empty or not in the file`);
      continue;
    }
    cut.set(
      name,
      Float32Array.from(
        samples.subarray(start, start + length),
        (sample) => sample / 32_768,
      ),
    );
  }
  if (problems.length > 0) {
    throw new AssetError(problems.join("\n"));
  }
  return { rate, clip: (name) => cut.get(name) };
}

const PCM = 1;
const HEADER_LENGTH = 44;

/** The samples of the one format that the build writes. */
function readSamples(file: ArrayBuffer, rate: number): Int16Array {
  const view = new DataView(file);
  const nameAt = (at: number) =>
    String.fromCharCode(...new Uint8Array(file, at, 4));
  if (
    file.byteLength < HEADER_LENGTH ||
    nameAt(0) !== "RIFF" ||
    nameAt(8) !== "WAVE" ||
    nameAt(36) !== "data"
  ) {
    throw new AssetError("the file with the sounds is no WAV file");
  }
  const length = view.getUint32(40, true);
  if (
    view.getUint16(20, true) !== PCM ||
    view.getUint16(22, true) !== 1 ||
    view.getUint32(24, true) !== rate ||
    view.getUint16(34, true) !== 16 ||
    length % 2 !== 0 ||
    HEADER_LENGTH + length > file.byteLength
  ) {
    throw new AssetError("the file with the sounds is damaged");
  }
  return Int16Array.from({ length: length / 2 }, (_, i) =>
    view.getInt16(HEADER_LENGTH + 2 * i, true),
  );
}
