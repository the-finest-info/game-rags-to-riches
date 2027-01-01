import { expect, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

test("food and alcohol run down while waiting, and rest falls once the alcohol is gone", async ({
  page,
}) => {
  const nobody = { dayChancePercent: 0, nightChancePercent: 0 };
  await changeConfig(page, {
    time: { daytimeHourSeconds: 0.8 },
    start: { food: 90, rest: 80, alcohol: 20 },
    runDown: { fullFoodHours: 20, fullRestHours: 40, fullAlcoholHours: 10 },
    robber: nobody,
    police: nobody,
    taxCollector: nobody,
  });
  await openGame(page);

  const readAt = async (clockText: string) => {
    const handle = await page.waitForFunction(
      (expected) => {
        if (document.querySelector(".clock")?.textContent !== expected) {
          return null;
        }
        const read = (name: string) =>
          Number(
            document.querySelector(`.${name} meter`)?.getAttribute("value"),
          );
        return {
          food: read("food"),
          rest: read("rest"),
          alcohol: read("alcohol"),
        };
      },
      clockText,
      { polling: "raf", timeout: 10_000 },
    );
    return (
      (await handle.jsonValue()) ?? {
        food: 0,
        rest: 0,
        alcohol: 0,
      }
    );
  };

  // After 1 hour (8:00 am): still drunk (alcohol wears off at 9:00 am), so rest has not fallen.
  const drunk = await readAt("8:00 am");
  expect(drunk.food).toBeLessThanOrEqual(86);
  expect(drunk.food).toBeGreaterThanOrEqual(80);
  expect(drunk.alcohol).toBeLessThanOrEqual(11);
  expect(drunk.alcohol).toBeGreaterThanOrEqual(1);
  expect(drunk.rest).toBe(80);

  // After 4 hours (11:00 am): sober for 2 hours, so alcohol is 0 and rest has fallen.
  const sober = await readAt("11:00 am");
  expect(sober.alcohol).toBe(0);
  expect(sober.food).toBeLessThanOrEqual(71);
  expect(sober.food).toBeGreaterThanOrEqual(65);
  expect(sober.rest).toBeLessThanOrEqual(76);
  expect(sober.rest).toBeGreaterThanOrEqual(72);
});
