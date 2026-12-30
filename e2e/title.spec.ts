import { expect, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

test("shows the title screen without advancing the clock, ignores other keys and held arrows, and starts with N", async ({
  page,
}) => {
  await changeConfig(page, {
    walking: { speedPixelsPerSecond: 300 },
    time: { daytimeHourSeconds: 2, nightHourSeconds: 1 },
    goal: { moneyCents: 25000000 },
    start: { moneyCents: 350, food: 50, rest: 60, alcohol: 0 },
    runDown: { fullFoodHours: 10, fullRestHours: 1e9 },
  });

  await page.goto("/");
  const title = page.locator("#title");
  const street = page.locator("#street");
  const status = page.locator("#status");

  await expect(title).toBeVisible();
  await expect(page.getByAltText("Rags to Riches")).toBeVisible();
  await expect(title).toContainText("Own $250,000 in as few days as possible.");
  await expect(title).toContainText("← → walk, ↑ go in or buy, Space pick up");
  await expect(title).toContainText("N new game");
  await expect(title).not.toContainText("continue");
  await expect(street).toHaveAttribute("inert", "");
  await expect(status).toHaveAttribute("inert", "");

  // Wait longer than an hour of the game and press other keys, including C without a saved game.
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press(" ");
  await page.keyboard.press("c");
  await page.keyboard.press("x");
  await page.waitForTimeout(2500);
  await expect(title).toBeVisible();

  // Hold an arrow key on the title screen, then press N: it must not walk after the title closes.
  await page.keyboard.down("ArrowRight");
  await page.keyboard.press("n");
  await expect(title).toBeHidden();
  await expect(street).not.toHaveAttribute("inert", "");
  await expect(status).not.toHaveAttribute("inert", "");

  // No time passed while the title screen was shown.
  await expect(page.locator(".day")).toHaveText("Day 1, Monday");
  await expect(page.locator(".clock")).toHaveText("7:00 am");
  await expect(page.locator(".city")).toHaveText("South City");
  await expect(page.locator(".money")).toHaveText("Cash $3.50");
  expect(
    Number(await page.getByLabel("Food").getAttribute("value")),
  ).toBeGreaterThanOrEqual(40);

  const before = await street.screenshot();
  await page.waitForTimeout(200);
  const after = await street.screenshot();
  await page.keyboard.up("ArrowRight");
  expect(after.equals(before)).toBe(true);
});

test("saves in the morning and continues from there after reloading the page", async ({
  page,
}) => {
  const baseConfig = {
    bank: { interestPercent: 10 },
    goal: { moneyCents: 100000 },
    start: {
      moneyCents: 200,
      bankCents: 10000,
      food: 100,
      rest: 100,
      alcohol: 0,
    },
    runDown: { fullFoodHours: 1e9, fullRestHours: 1e9 },
  };
  await changeConfig(page, {
    ...baseConfig,
    time: { daytimeHourSeconds: 0.2, nightHourSeconds: 0.1 },
  });

  await openGame(page);
  await expect(page.locator(".day")).toHaveText("Day 2, Tuesday", {
    timeout: 10_000,
  });
  await expect(page.locator(".bank")).toHaveText("Bank $110.00");
  // Let the clock move past 7 am so the reload proves the state comes from the morning save.
  await expect(page.locator(".clock")).not.toHaveText("7:00 am");

  // Slow down the clock on reload so 7:00 am stays readable after continuing.
  await page.unroute("**/config.json");
  await changeConfig(page, {
    ...baseConfig,
    time: { daytimeHourSeconds: 60, nightHourSeconds: 60 },
  });

  await page.reload();
  const title = page.locator("#title");
  await expect(title).toBeVisible();
  await expect(title).toContainText("C continue: Day 2, Tuesday, N new game");

  await page.keyboard.press("c");
  await expect(title).toBeHidden();
  await expect(page.locator(".day")).toHaveText("Day 2, Tuesday");
  await expect(page.locator(".clock")).toHaveText("7:00 am");
  await expect(page.locator(".bank")).toHaveText("Bank $110.00");
});

test("removes the saved game when the game is lost and when it is won", async ({
  page,
}) => {
  // Lose on day 2 after the morning save.
  await changeConfig(page, {
    time: { daytimeHourSeconds: 0.16, nightHourSeconds: 0.08 },
    start: { food: 100, rest: 100, alcohol: 0 },
    runDown: { fullFoodHours: 30, fullRestHours: 1e9 },
  });
  await openGame(page);
  await expect(page.locator(".day")).toHaveText("Day 2, Tuesday", {
    timeout: 10_000,
  });
  await expect(page.locator("#end")).toContainText("Game over", {
    timeout: 10_000,
  });

  await page.reload();
  const title = page.locator("#title");
  await expect(title).toContainText("N new game");
  await expect(title).not.toContainText("continue");

  // Win on day 3 after a morning save on day 2.
  await page.unroute("**/config.json");
  await changeConfig(page, {
    time: { daytimeHourSeconds: 0.16, nightHourSeconds: 0.08 },
    bank: { interestPercent: 10 },
    goal: { moneyCents: 12000 },
    start: {
      moneyCents: 0,
      bankCents: 10000,
      food: 100,
      rest: 100,
      alcohol: 0,
    },
    runDown: { fullFoodHours: 1e9, fullRestHours: 1e9 },
  });
  await openGame(page);
  await expect(page.locator(".day")).toHaveText("Day 2, Tuesday", {
    timeout: 10_000,
  });
  await expect(page.locator("#end")).toContainText("You are rich!", {
    timeout: 10_000,
  });

  await page.reload();
  await expect(title).toContainText("N new game");
  await expect(title).not.toContainText("continue");
});
