import { expect, type Page, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

async function rideNorth(page: Page) {
  await page.keyboard.down("ArrowRight");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return page.locator(".tickets").textContent();
      },
      { intervals: [50], timeout: 15_000 },
    )
    .toBe("Subway tickets 0");
  await page.keyboard.up("ArrowRight");
}

/** Holds a direction key until the bank counter shows the next expected amount, then releases it. */
async function stepAmount(
  page: Page,
  key: "ArrowLeft" | "ArrowRight",
  expected: string,
) {
  await page.keyboard.down(key);
  await expect(page.locator("#bank")).toContainText(expected);
  await page.keyboard.up(key);
  // Let at least one step see the released key before the next press.
  await page.waitForTimeout(50);
}

test("the character rides to North City, pays money into the bank, takes some out and leaves", async ({
  page,
}) => {
  await changeConfig(page, {
    walking: { speedPixelsPerSecond: 140 },
    time: { daytimeHourSeconds: 60 },
    doorway: { enterDurationSeconds: 0.01 },
    subway: { purchaseDurationSeconds: 0.1, rideDurationSeconds: 0.2 },
    // Shops and clerk are closed at 7 am so only the station and bank open.
    allNightStore: { opensAt: 20, closesAt: 21 },
    clerk: { startsAt: 10 },
    bank: { opensAt: 7, closesAt: 20, openDays: 7, interestPercent: 3 },
    goal: { moneyCents: 100000 },
    start: {
      moneyCents: 25000,
      bankCents: 0,
      tickets: 1,
      food: 80,
      rest: 80,
      alcohol: 0,
    },
    runDown: { fullFoodHours: 1e9, fullRestHours: 1e9 },
  });

  await openGame(page);
  const city = page.locator(".city");
  const money = page.locator(".money");
  const bank = page.locator(".bank");
  const counter = page.locator("#bank");

  await expect(city).toHaveText("South City");
  await expect(money).toHaveText("Cash $250.00");
  await expect(bank).toHaveText("Bank $0.00");
  await expect(counter).toBeEmpty();

  await rideNorth(page);
  await expect(city).toHaveText("North City");

  // Walk left from North City station into the bank next to it.
  await page.keyboard.down("ArrowLeft");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        // At the counter another press would pay in.
        await page.waitForTimeout(100);
        return counter.textContent();
      },
      { intervals: [50], timeout: 15_000 },
    )
    .toContain("Bank");
  await page.keyboard.up("ArrowLeft");
  await page.waitForTimeout(50);

  await expect(counter).toContainText("Cash $250.00");
  await expect(counter).toContainText("In the bank $0.00");
  await expect(counter).toContainText("3% interest every day");
  await expect(counter).toContainText("← everything →");

  // Pay in everything.
  await page.keyboard.press("ArrowUp");
  await expect(money).toHaveText("Cash $0.00");
  await expect(bank).toHaveText("Bank $250.00");
  await expect(counter).toContainText("Cash $0.00");
  await expect(counter).toContainText("In the bank $250.00");

  // Choose $100.00 and take it out.
  await stepAmount(page, "ArrowLeft", "← $10,000.00 →");
  await stepAmount(page, "ArrowLeft", "← $1,000.00 →");
  await stepAmount(page, "ArrowLeft", "← $100.00 →");
  await page.keyboard.press(" ");
  await expect(money).toHaveText("Cash $100.00");
  await expect(bank).toHaveText("Bank $150.00");

  // Leave the counter back to North City.
  await page.keyboard.press("ArrowDown");
  await expect(counter).toBeEmpty();
  await expect(city).toHaveText("North City");
});

test("reaching the goal by interest shows the victory message and starts a new game", async ({
  page,
}) => {
  await changeConfig(page, {
    time: { daytimeHourSeconds: 0.1, nightHourSeconds: 0.05 },
    bank: { interestPercent: 10 },
    goal: { moneyCents: 11000 },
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
  const end = page.locator("#end");
  const bank = page.locator(".bank");
  const money = page.locator(".money");
  const day = page.locator(".day");

  await expect(bank).toHaveText("Bank $100.00");
  await expect(end).toBeEmpty();

  // At Day 2, 7:00 am, 10% interest raises $100.00 to $110.00 and wins the game.
  await expect(end).toContainText("You are rich!", { timeout: 10_000 });
  await expect(end).toContainText("You own $110.00 after 2 days.");
  await expect(end).toContainText("Day 2, Tuesday, 7:00 am");
  await expect(end).toContainText("Press N for a new game.");
  await expect(bank).toHaveText("Bank $110.00");
  await expect(day).toHaveText("Day 2, Tuesday");

  // Other keys have no effect and the clock stays stopped.
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(200);
  await expect(day).toHaveText("Day 2, Tuesday");
  await expect(end).toContainText("You are rich!");

  // N starts a new game with the configured start values.
  await page.keyboard.press("n");
  await expect(end).toBeEmpty();
  await expect(day).toHaveText("Day 1, Monday");
  await expect(money).toHaveText("Cash $0.00");
  await expect(bank).toHaveText("Bank $100.00");
});
