import { expect, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

test("the character sells a bottle and buys food in a shop", async ({
  page,
}) => {
  await changeConfig(page, {
    doorway: { enterDurationSeconds: 0.2, insideDurationSeconds: 0.2 },
    bottles: { refundCents: 30 },
    allNightStore: { priceCents: 150, food: 40 },
    start: { food: 25 },
    // The food changes by the trade only.
    runDown: { fullFoodHours: 1e9 },
  });
  await openGame(page);
  const money = page.locator(".money");
  const bottles = page.locator(".bottles");
  const food = page.getByLabel("Food");
  await expect(page.locator(".day")).toHaveText("Day 1, Monday");
  await expect(money).toHaveText("Cash $2.00");
  await expect(bottles).toHaveText("Bottles 1");

  await page.keyboard.down("ArrowRight");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return bottles.textContent();
      },
      { intervals: [50], timeout: 15_000 },
    )
    .toBe("Bottles 0");
  await page.keyboard.up("ArrowRight");
  await expect(money).toHaveText("Cash $2.30");
  await expect(food).toHaveAttribute("value", "25");

  // A press while the character is still inside is lost.
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return money.textContent();
      },
      { intervals: [50], timeout: 10_000 },
    )
    .toBe("Cash $0.80");
  await expect(food).toHaveAttribute("value", "65");
  await expect(bottles).toHaveText("Bottles 0");
});
