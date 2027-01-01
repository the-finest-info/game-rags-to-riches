import type { Picture } from "../../src/assets/artwork";

/** The file is no PNG file or has a format that TS-3.1 does not allow; the message says what is wrong. */
export class PngError extends Error {}

/** Reads the formats of TS-3.1. Half transparent pixels are read as they are. Throws a PngError. */
export function readPng(file: Uint8Array): Picture {
  throw new Error("not written yet");
}

/** Writes red, green, blue and alpha with 8 bits each. */
export function writePng(picture: Picture): Uint8Array {
  throw new Error("not written yet");
}
