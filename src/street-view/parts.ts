import { drawText, textWidth } from "./font";
import type { Palette } from "./palette";
import type { Fill } from "./sprite";

/** The first row of the pavement; fronts and open land end above it. */
export const GROUND_Y = 124;
export const DOOR_HEIGHT = 44;

/** Whole dollars without cents, e.g. $2, otherwise $0.50. */
export function priceText(cents: number): string {
  const dollars = cents / 100;
  return `$${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)}`;
}

/** Writes on a sign; the letters are 10 pixels high. */
export function write(
  fill: Fill,
  palette: Palette,
  text: string,
  x: number,
  y: number,
): void {
  drawText((...area) => fill(palette.signText, ...area), text, x, y, 2);
}

/** A sign as wide as its text, with its middle at x. */
export function drawBoard(
  fill: Fill,
  palette: Palette,
  text: string,
  middle: number,
  y: number,
): void {
  const width = textWidth(text, 2);
  const x = middle - width / 2;
  fill(palette.sign, x - 2, y, width + 4, 14);
  write(fill, palette, text, x, y + 2);
}

/** The door leaf is open to the inside, light falls out. */
export function drawDoorway(fill: Fill, palette: Palette, x: number): void {
  const top = GROUND_Y - DOOR_HEIGHT;
  fill(palette.frame, x, top, 24, DOOR_HEIGHT);
  fill(palette.doorLight, x + 2, top + 2, 20, DOOR_HEIGHT - 2);
  fill(palette.door, x + 2, top + 2, 3, DOOR_HEIGHT - 2);
}

export function drawClosedDoor(fill: Fill, palette: Palette, x: number): void {
  const top = GROUND_Y - DOOR_HEIGHT;
  fill(palette.frame, x, top, 24, DOOR_HEIGHT);
  fill(palette.door, x + 2, top + 2, 20, DOOR_HEIGHT - 2);
  fill(palette.frame, x + 17, GROUND_Y - 22, 2, 2);
}
