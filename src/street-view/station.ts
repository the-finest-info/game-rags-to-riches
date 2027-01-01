import type { City } from "../rules/cities";
import type { Stage } from "./figure";
import { DOOR_HEIGHT, drawBoard, drawDoor, GROUND_Y, priceText } from "./parts";

/** Draws the station of a city with its left edge at a column. */
export function drawStation(
  stage: Stage,
  left: number,
  { name, station }: City,
  ticketPriceCents: number,
): void {
  const { surface, clips } = stage;
  const { doors, window } = station;
  const wall = clips.clip("street/station", 0, 0);
  surface.draw(wall, left, GROUND_Y - wall.height);

  for (const { to, x, width } of doors) {
    const label = to.replace(" City", "").toUpperCase();
    const middle = left + x + width / 2;
    drawBoard(stage, label, middle, GROUND_Y - DOOR_HEIGHT - 16);
    if (to === name) {
      drawDoor(stage, left + x, false);
    } else {
      const stairs = clips.clip("street/stairs", 0, 0);
      surface.draw(stairs, left + x, GROUND_Y - DOOR_HEIGHT);
    }
  }
  const [first] = doors;
  const last = doors[doors.length - 1];
  const middleOfDoors = left + (first.x + last.x + last.width) / 2;
  drawBoard(stage, "SUBWAY", middleOfDoors, GROUND_Y - 84);

  const middle = left + window.x + window.width / 2;
  drawBoard(stage, "TICKET", middle, GROUND_Y - 77);
  drawBoard(stage, priceText(ticketPriceCents), middle, GROUND_Y - 62);
}
