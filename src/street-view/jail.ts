import { CELL_X } from "../rules/cities";
import type { Stage } from "./figure";
import { GROUND_Y } from "./parts";
import { standOn } from "./surface";

/** The cell is high enough for the whole character, right below the sign. */
const BOTTOM = GROUND_Y - 3;

/** Draws the bars of the cell, which is a part of the front, with what is behind them. */
export function drawCell(
  { surface, clips }: Stage,
  left: number,
  drawPrisoner: ((x: number, feet: number) => void) | undefined,
): void {
  const middle = left + CELL_X;
  drawPrisoner?.(middle, BOTTOM - 2);
  standOn(surface, clips.clip("street/cell-bars", 0, 0), middle, BOTTOM);
}
