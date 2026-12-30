import { expect, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

test("the game ends without food, and N starts a new one", async ({ page }) => {
  await changeConfig(page, {
    time: { daytimeHourSeconds: 1 },
    start: { food: 50, rest: 50, alcohol: 0, moneyCents: 300 },
    // The food is empty at 9 am.
    runDown: { fullFoodHours: 5, fullRestHours: 1e9 },
  });
  await openGame(page);
  const message = page.locator("#end");
  await expect(message).toBeEmpty();
  // The food lasts 2.5 seconds, longer on a slow computer.
  await expect(message).toContainText("Game over", { timeout: 15_000 });
  await expect(message).toContainText("no food");
  await expect(message).toContainText("Day 1, Monday, 9:00 am");
  await expect(message).toContainText("N");
  await expect(message).toBeVisible();
  const street = await page.locator("#street").boundingBox();
  const box = await message.boundingBox();
  expect(box?.y).toBeGreaterThan(street?.y ?? Infinity);
  expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThan(
    (street?.y ?? 0) + (street?.height ?? 0),
  );

  const status = page.locator("#status");
  await expect(page.locator(".clock")).toHaveText("9:00 am");
  await expect(page.getByLabel("Food")).toHaveAttribute("value", "0");
  await expect(page.getByLabel("Rest")).toHaveAttribute("value", "50");
  await expect(page.locator(".money")).toHaveText("Cash $3.00");
  const last = await status.innerHTML();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight", { delay: 1200 });
  expect(await status.innerHTML()).toBe(last);
  await expect(message).toContainText("Game over");

  await page.keyboard.press("n");
  await expect(message).toBeEmpty();
  await expect(page.locator(".day")).toHaveText("Day 1, Monday");
  await expect(page.locator(".clock")).toHaveText("7:00 am");
  await expect(page.locator(".money")).toHaveText("Cash $3.00");
  expect(
    Number(await page.getByLabel("Food").getAttribute("value")),
  ).toBeGreaterThan(0);
});
