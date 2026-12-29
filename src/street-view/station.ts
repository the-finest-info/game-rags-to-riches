import type { City } from "../rules/cities";
import type { Palette } from "./palette";
import { DOOR_HEIGHT, drawBoard, drawClosedDoor, GROUND_Y } from "./parts";
import type { Fill } from "./sprite";

const HEIGHT = 94;

/** Whole dollars without cents, e.g. $2, otherwise $0.50. */
function priceText(cents: number): string {
  const dollars = cents / 100;
  return `$${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)}`;
}

/** Steps that lead down and get smaller. */
function drawStairs(
  fill: Fill,
  palette: Palette,
  x: number,
  width: number,
): void {
  const top = GROUND_Y - DOOR_HEIGHT;
  fill(palette.frame, x, top, width, DOOR_HEIGHT);
  fill(palette.stairwell, x + 2, top + 2, width - 4, DOOR_HEIGHT - 2);
  for (let i = 0; i < 5; i++) {
    fill(palette.stairs, x + 2 + i, GROUND_Y - 3 - i * 5, width - 4 - 2 * i, 1);
  }
}

/** Draws the station of a city with its left edge at a column. */
export function drawStation(
  fill: Fill,
  palette: Palette,
  left: number,
  { name, station }: City,
  ticketPriceCents: number,
): void {
  const { width, doors, window } = station;
  const top = GROUND_Y - HEIGHT;
  fill(palette.station, left, top, width, HEIGHT);
  for (let y = top + 6; y < GROUND_Y; y += 12) {
    fill(palette.stationTrim, left, y, width, 1);
  }
  fill(palette.frame, left, top - 3, width, 3);

  for (const { to, x, width: doorWidth } of doors) {
    const label = to.replace(" City", "").toUpperCase();
    drawBoard(
      fill,
      palette,
      label,
      left + x + doorWidth / 2,
      GROUND_Y - DOOR_HEIGHT - 16,
    );
    if (to === name) {
      drawClosedDoor(fill, palette, left + x);
    } else {
      drawStairs(fill, palette, left + x, doorWidth);
    }
  }
  const [first] = doors;
  const last = doors[doors.length - 1];
  const middleOfDoors = left + (first.x + last.x + last.width) / 2;
  drawBoard(fill, palette, "SUBWAY", middleOfDoors, GROUND_Y - 84);

  const booth = left + window.x;
  fill(palette.sign, booth, GROUND_Y - 78, window.width, 32);
  const middle = booth + window.width / 2;
  drawBoard(fill, palette, "TICKET", middle, GROUND_Y - 77);
  drawBoard(fill, palette, priceText(ticketPriceCents), middle, GROUND_Y - 62);
  fill(palette.frame, booth, GROUND_Y - 44, window.width, 30);
  fill(palette.doorLight, booth + 3, GROUND_Y - 42, window.width - 6, 22);
  // The counter.
  fill(palette.door, booth - 3, GROUND_Y - 18, window.width + 6, 4);
}
