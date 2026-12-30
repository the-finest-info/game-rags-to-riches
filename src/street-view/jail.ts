import { CELL_X } from "../rules/cities";
import type { Palette } from "./palette";
import { GROUND_Y } from "./parts";
import type { Fill } from "./sprite";

/** The cell is high enough for the whole character, right below the sign. */
const WIDTH = 100;
const HEIGHT = 42;
const BAR_EVERY = 8;

/** Draws the window of the cell, with what is in it behind the bars. */
export function drawCell(
  fill: Fill,
  palette: Palette,
  left: number,
  drawPrisoner: ((x: number, feet: number) => void) | undefined,
): void {
  const middle = left + CELL_X;
  const x = middle - WIDTH / 2;
  const top = GROUND_Y - HEIGHT - 3;
  fill(palette.frame, x, top, WIDTH, HEIGHT);
  fill(palette.glass, x + 2, top + 2, WIDTH - 4, HEIGHT - 4);
  drawPrisoner?.(middle, top + HEIGHT - 2);
  for (let bar = x + BAR_EVERY; bar < x + WIDTH - 2; bar += BAR_EVERY) {
    fill(palette.frame, bar, top, 1, HEIGHT);
  }
}
