import { expect, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

test("the character picks up money", async ({ page }) => {
  await changeConfig(page, {
    walking: { speedPixelsPerSecond: 300 },
    pickUp: { durationSeconds: 0.1 },
    southItems: { coinsPerDay: 100 },
  });
  await openGame(page);
  const money = page.locator(".money");
  await expect(money).toHaveText("Cash $2.00");
  await expect(page.locator(".keys")).toContainText("Space pick up");

  await page.keyboard.down("ArrowRight");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("Space");
        const text = await money.textContent();
        return Number(text?.replace("Cash $", ""));
      },
      { intervals: [50], timeout: 15_000 },
    )
    .toBeGreaterThan(2);
  await page.keyboard.up("ArrowRight");
});
