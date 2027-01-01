import type { Stage } from "./figure";
import { textWidth, write } from "./texts";

/** The first row of the pavement; fronts and open land end above it. */
export const GROUND_Y = 124;
export const DOOR_HEIGHT = 44;

/** Whole dollars without cents, e.g. $2, otherwise $0.50. */
export function priceText(cents: number): string {
  const dollars = cents / 100;
  return `$${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)}`;
}

/** A sign as wide as its text, with its middle at x. */
export function drawBoard(
  { surface, clips }: Stage,
  text: string,
  middle: number,
  y: number,
): void {
  const width = textWidth(text);
  const x = middle - width / 2;
  surface.draw(clips.board(width + 4, 14), x - 2, y);
  write(surface, clips, text, x, y + 2);
}

/** An open door lets light fall out. */
export function drawDoor(
  { surface, clips }: Stage,
  x: number,
  isOpen: boolean,
): void {
  const door = clips.clip("street/doors", 0, isOpen ? "open" : "closed");
  surface.draw(door, x, GROUND_Y - DOOR_HEIGHT);
}
