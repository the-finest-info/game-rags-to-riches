import { expect, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

const stillWorld = {
  time: { daytimeHourSeconds: 600, nightHourSeconds: 600 },
  start: { food: 100, rest: 100, alcohol: 0 },
  runDown: { fullFoodHours: 1e9, fullRestHours: 1e9, fullAlcoholHours: 1e9 },
};

test("pedestrians walk across the street while the character stands", async ({
  page,
}) => {
  await changeConfig(page, {
    ...stillWorld,
    pedestrians: {
      arrivalSeconds: 0.02,
      slowestPixelsPerSecond: 60,
      fastestPixelsPerSecond: 75,
      heightPixels: 4,
    },
    southPedestrians: { perHour: Array.from({ length: 24 }, () => 4) },
  });

  await openGame(page);
  const street = page.locator("#street");
  const first = await street.screenshot();

  let second = first;
  await expect
    .poll(
      async () => {
        second = await street.screenshot();
        return !second.equals(first);
      },
      { intervals: [100], timeout: 5_000 },
    )
    .toBe(true);

  await expect
    .poll(async () => !(await street.screenshot()).equals(second), {
      intervals: [100],
      timeout: 5_000,
    })
    .toBe(true);

  await expect(page.locator(".city")).toHaveText("South City");
  await expect(page.locator(".clock")).toHaveText("7:00 am");
});

test("the street picture stays the same when perHour is 0", async ({
  page,
}) => {
  await changeConfig(page, {
    ...stillWorld,
    pedestrians: {
      arrivalSeconds: 0.02,
      slowestPixelsPerSecond: 60,
      fastestPixelsPerSecond: 75,
      heightPixels: 4,
    },
    southPedestrians: { perHour: Array.from({ length: 24 }, () => 0) },
  });

  await openGame(page);
  const street = page.locator("#street");
  const first = await street.screenshot();
  await page.waitForTimeout(500);
  const second = await street.screenshot();

  expect(second.equals(first)).toBe(true);
});
