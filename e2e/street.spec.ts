import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { readPng } from "../scripts/assets/png";
import { changeConfig, openGame } from "./config";

const VIEW_WIDTH = 320;
const VIEW_HEIGHT = 152;
const GROUND_Y = 124;
const MIDDLE = VIEW_WIDTH / 2;
// The game starts at x = 800, in front of nightStore (x = 740, width = 200, doorway at x = 162).
const START_X = 800;
const FRONT_X = 740;
const DOOR_X = 162;

test("the canvas of the built game shows the pixels of street/sky and the starting front", async ({
  page,
}) => {
  await changeConfig(page, {});
  await openGame(page);
  await expect(page.locator(".city")).toHaveText("South City");

  const sky = readPng(readFileSync("art/street/sky.png"));
  const front = readPng(readFileSync("art/fronts/nightStore.png"));
  const frontLeft = MIDDLE + (FRONT_X - START_X);
  const frontTop = GROUND_Y - front.height;

  // Wait until the first non-dark street frame has been drawn.
  await expect
    .poll(() =>
      page.evaluate(
        ([x, y]) => {
          const data = document
            .querySelector("canvas")
            ?.getContext("2d")
            ?.getImageData(x, y, 1, 1).data;
          return data ? [data[0], data[1], data[2]] : [];
        },
        [frontLeft, 0] as const,
      ),
    )
    .toEqual([
      sky.data[4 * (frontLeft % sky.width)],
      sky.data[4 * (frontLeft % sky.width) + 1],
      sky.data[4 * (frontLeft % sky.width) + 2],
    ]);

  const canvasData = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    const data = canvas
      ?.getContext("2d")
      ?.getImageData(0, 0, canvas.width, canvas.height).data;
    return data ? Array.from(data) : [];
  });
  expect(canvasData).toHaveLength(VIEW_WIDTH * VIEW_HEIGHT * 4);

  let checkedSky = 0;
  for (let sy = 0; sy < frontTop; sy++) {
    for (let sx = frontLeft; sx < frontLeft + front.width; sx++) {
      const si = 4 * (sy * sky.width + (sx % sky.width));
      const ci = 4 * (sy * VIEW_WIDTH + sx);
      expect(canvasData.slice(ci, ci + 3), `sky ${sx},${sy}`).toEqual([
        sky.data[si],
        sky.data[si + 1],
        sky.data[si + 2],
      ]);
      checkedSky++;
    }
  }
  expect(checkedSky).toBeGreaterThan(100);

  let checkedFront = 0;
  for (let y = 0; y < front.height; y++) {
    const sy = frontTop + y;
    for (let x = 0; x < front.width; x++) {
      const sx = frontLeft + x;
      const fi = 4 * (y * front.width + x);
      if (front.data[fi + 3] === 0) {
        continue;
      }
      // Exclude door, boards (x in [12, 162), y in [44, 114)), and character in the middle.
      const isDoor = x >= DOOR_X && x < DOOR_X + 24 && sy >= GROUND_Y - 44;
      const isBoards = x >= 12 && x < DOOR_X && sy >= 44 && sy < 114;
      const isCharacter =
        sx >= MIDDLE - 12 && sx < MIDDLE + 12 && sy >= GROUND_Y - 20;
      if (isDoor || isBoards || isCharacter) {
        continue;
      }
      const ci = 4 * (sy * VIEW_WIDTH + sx);
      expect(canvasData.slice(ci, ci + 3), `front ${x},${y}`).toEqual([
        front.data[fi],
        front.data[fi + 1],
        front.data[fi + 2],
      ]);
      checkedFront++;
    }
  }
  expect(checkedFront).toBeGreaterThan(100);
});
