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
export function readSounds(): Sounds<string> {
  throw new Error("not yet written");
}
