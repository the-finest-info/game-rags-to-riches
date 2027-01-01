import type { SheetName } from "../assets/sheets";
import type { Enemy, EnemyKind } from "../rules/enemies";
import { frameAt, type Stage } from "./figure";
import type { Palette } from "./palette";
import { drawBoard } from "./parts";
import { standOn } from "./surface";

const sheets: Readonly<Record<EnemyKind, SheetName>> = {
  robber: "enemies/robber",
  police: "enemies/police",
  taxCollector: "enemies/tax-collector",
};

/** From the feet of the tax collector to the upper edge of his board. */
const BOARD_HEIGHT = 51;

/** Draws an enemy with its middle at x and its feet above y. */
export function drawEnemy(
  { surface, artwork, figures, isDay }: Stage,
  { kind, x: position, facing }: Enemy,
  palette: Palette,
  x: number,
  y: number,
): void {
  const sheet = sheets[kind];
  const picture = figures.picture([{ sheet, row: 0 }], {
    frame: frameAt(artwork, [sheet], position),
    isMirrored: facing === "left",
    tallerPixels: 0,
    lean: 0,
    isDay,
  });
  standOn(surface, picture, x, y);
  if (kind === "taxCollector") {
    drawBoard(surface.fill, palette, "TAX", x, y - BOARD_HEIGHT);
  }
}
