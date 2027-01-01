/** The file is no WAV file or has a format that TS-13.1 does not allow; the message contains "format". */
export class WavError extends Error {}

export interface Wave {
  readonly rate: number;
  /** One or two of the same length, each sample from -1 to 1 (that of 16 bits divided by 32,768). */
  readonly channels: readonly Float64Array[];
}

/** Reads the formats of TS-13.1. Throws a WavError. A file without samples has channels of the length 0. */
export function readWav(file: Uint8Array): Wave {
  void file;
  throw new Error("not yet written");
}

/** Writes one channel with 16 bits. */
export function writeWav(samples: Int16Array, rate: number): Uint8Array {
  void [samples, rate];
  throw new Error("not yet written");
}

/** One channel with SAMPLE_RATE and 16 bits. In a loop the filter takes the other end for what is beyond an edge. */
export function convert(wave: Wave, isLoop: boolean): Int16Array {
  void [wave, isLoop];
  throw new Error("not yet written");
}
