import { expect, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

test("food, rest and alcohol run down while the player waits", async ({
  page,
}) => {
  await changeConfig(page, {
    time: { daytimeHourSeconds: 1 },
    start: { food: 90, rest: 80, alcohol: 70 },
    runDown: { fullFoodHours: 20, fullRestHours: 40, fullAlcoholHours: 10 },
  });
  await openGame(page);
  // Reads all values in the picture in which the hour begins.
  const values = await page.waitForFunction(
    () => {
      if (document.querySelector(".clock")?.textContent !== "10:00 am") {
        return null;
      }
      const read = (name: string) =>
        Number(document.querySelector(`.${name} meter`)?.getAttribute("value"));
      return {
        food: read("food"),
        rest: read("rest"),
        alcohol: read("alcohol"),
      };
    },
    undefined,
    { polling: "raf", timeout: 10_000 },
  );
  const { food, rest, alcohol } = (await values.jsonValue()) ?? {
    food: 0,
    rest: 0,
    alcohol: 0,
  };
  // Three hours have passed, and at most a part of the fourth; the meters round up.
  expect(food).toBeLessThanOrEqual(76);
  expect(food).toBeGreaterThanOrEqual(70);
  expect(rest).toBeLessThanOrEqual(74);
  expect(rest).toBeGreaterThanOrEqual(70);
  expect(alcohol).toBeLessThanOrEqual(41);
  expect(alcohol).toBeGreaterThanOrEqual(30);
});
