import type { Clips } from "./clips";
import type { Surface } from "./surface";

/** From the start of a letter to that of the next one. */
const STEP = 8;
const GAP = 2;

/** The width of a text in pixels: 6 for each letter and 2 between two of them; not for an empty text. */
export function textWidth(text: string): number {
  return text.length * STEP - GAP;
}

/** Writes with the clips of "letters", x and y are the upper left corner; an Error if a letter is missing. */
export function write(
  surface: Surface,
  clips: Clips,
  text: string,
  x: number,
  y: number,
): void {
  [...text].forEach((letter, index) => {
    surface.draw(clips.clip("letters", 0, letter), x + index * STEP, y);
  });
}
