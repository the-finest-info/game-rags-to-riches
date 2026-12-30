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

test("a robber appears with 100% chance, takes all cash, leaves bank money safe and tells news", async ({
  page,
}) => {
  await changeConfig(page, {
    time: { daytimeHourSeconds: 0.2, nightHourSeconds: 0.2 },
    robber: {
      speedPixelsPerSecond: 200,
      chaseSeconds: 10,
      dayChancePercent: 100,
      nightChancePercent: 100,
    },
    start: {
      moneyCents: 1200,
      bankCents: 5000,
      haircutDays: 5,
      food: 100,
      rest: 100,
      alcohol: 0,
    },
    runDown: { fullFoodHours: 1e9, fullRestHours: 1e9 },
  });

  await openGame(page);
  const money = page.locator(".money");
  const bank = page.locator(".bank");
  const news = page.locator("#news");

  await expect(money).toHaveText("Cash $12.00");
  await expect(bank).toHaveText("Bank $50.00");
  await expect(news).toBeEmpty();

  await expect(news).toContainText("A robber took $12.00.", {
    timeout: 10_000,
  });
  await expect(money).toHaveText("Cash $0.00");
  await expect(bank).toHaveText("Bank $50.00");
});

test("the police bring a player without a haircut to the South City jail, and they come out fed and rested", async ({
  page,
}) => {
  await changeConfig(page, {
    // Slow enough to hit the first door of the station, the one to North City.
    walking: { speedPixelsPerSecond: 140 },
    // Long enough to reach the station before the next policeman comes.
    time: { daytimeHourSeconds: 6, nightHourSeconds: 6 },
    doorway: { enterDurationSeconds: 0.01, insideDurationSeconds: 0.1 },
    subway: { rideDurationSeconds: 0.1 },
    // Close the 24-hour store before the station so riding north enters the station first.
    allNightStore: { opensAt: 20, closesAt: 21 },
    police: {
      speedPixelsPerSecond: 300,
      chaseSeconds: 10,
      dayChancePercent: 100,
      nightChancePercent: 100,
    },
    jail: { durationSeconds: 0.6, hours: 4, food: 80, rest: 50 },
    start: {
      moneyCents: 1000,
      bankCents: 0,
      tickets: 1,
      haircutDays: 0,
      food: 15,
      rest: 30,
      alcohol: 0,
    },
    runDown: { fullFoodHours: 1e9, fullRestHours: 1e9 },
  });

  await openGame(page);
  const city = page.locator(".city");
  const clock = page.locator(".clock");
  const money = page.locator(".money");
  const food = page.locator(".food meter");
  const rest = page.locator(".rest meter");
  const news = page.locator("#news");

  await expect(city).toHaveText("South City");
  await rideNorth(page);
  await expect(city).toHaveText("North City");

  // At 8 am the police catch the player in North City and bring them to the South City jail.
  await expect(news).toContainText("In jail: get a haircut.", {
    timeout: 10_000,
  });
  await expect(city).toHaveText("South City");
  await expect(money).toHaveText("Cash $10.00");

  // After the stay in jail four hours have passed and food and rest have risen.
  await expect(clock).toHaveText("12:00 pm", { timeout: 10_000 });
  await expect(food).toHaveAttribute("value", "95");
  await expect(rest).toHaveAttribute("value", "80");

  // The character can walk again: left to the station, where it buys a $2.00 ticket.
  await page.keyboard.down("ArrowLeft");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return money.textContent();
      },
      { intervals: [50], timeout: 10_000 },
    )
    .toBe("Cash $8.00");
  await page.keyboard.up("ArrowLeft");
});
