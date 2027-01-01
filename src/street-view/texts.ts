import type { Clips } from "./clips";
import type { Surface } from "./surface";

/** The width of a text in pixels: 6 for each letter and 2 between two of them; not for an empty text. */
export function textWidth(text: string): number {
  throw new Error(`not written yet ${text}`);
}

/** Writes with the clips of "letters", x and y are the upper left corner; an Error if a letter is missing. */
export function write(
  surface: Surface,
  clips: Clips,
  text: string,
  x: number,
  y: number,
): void {
  throw new Error(`not written yet ${surface} ${clips} ${text} ${x} ${y}`);
}
