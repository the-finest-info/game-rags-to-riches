import { expect, test } from "@playwright/test";
import { changeConfig } from "./config";

test("food, rest and alcohol run down while the player waits", async ({
  page,
}) => {
  await changeConfig(page, {
    time: { daytimeHourSeconds: 1 },
    start: { food: 90, rest: 80, alcohol: 70 },
    runDown: { fullFoodHours: 20, fullRestHours: 40, fullAlcoholHours: 10 },
  });
  await page.goto("/");
  const value = async (label: string) =>
    Number(await page.getByLabel(label).getAttribute("value"));
  await expect(page.locator(".clock")).toHaveText("10:00 am");
  const [food, rest, alcohol] = [
    await value("Food"),
    await value("Rest"),
    await value("Alcohol"),
  ];
  // Three hours have passed, and a part of the fourth.
  expect(food).toBeLessThanOrEqual(75);
  expect(food).toBeGreaterThan(60);
  expect(rest).toBeLessThanOrEqual(73);
  expect(rest).toBeGreaterThan(65);
  expect(alcohol).toBeLessThanOrEqual(40);
  expect(alcohol).toBeGreaterThan(20);
});
