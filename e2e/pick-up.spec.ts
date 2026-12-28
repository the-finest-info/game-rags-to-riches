import { expect, test } from "@playwright/test";
import { changeConfig } from "./config";

test("the character picks up money", async ({ page }) => {
  await changeConfig(page, {
    walking: { speedPixelsPerSecond: 300 },
    pickUp: { durationSeconds: 0.1 },
    items: { coinsPerDay: 100 },
  });
  await page.goto("/");
  const money = page.locator(".money");
  await expect(money).toHaveText("Money $2.00");
  await expect(page.locator(".keys")).toContainText("Space pick up");

  await page.keyboard.down("ArrowRight");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("Space");
        return money.textContent();
      },
      { intervals: [50], timeout: 15_000 },
    )
    .not.toBe("Money $2.00");
  await page.keyboard.up("ArrowRight");
});
