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

test("the character rides to North City, begins as a packer and sees clock and job", async ({
  page,
}) => {
  await changeConfig(page, {
    walking: { speedPixelsPerSecond: 140 },
    time: { daytimeHourSeconds: 60 },
    doorway: { enterDurationSeconds: 0.01 },
    subway: {
      purchaseDurationSeconds: 0.1,
      rideDurationSeconds: 0.2,
    },
    work: { durationSeconds: 0.3 },
    // Shops and clerk on the way are closed at 7 am.
    allNightStore: { opensAt: 20, closesAt: 21 },
    restaurant: { opensAt: 20, closesAt: 21 },
    packer: {
      title: "PACKER",
      startsAt: 7,
      hours: 7,
      payCents: 5000,
      food: 30,
      rest: 25,
      daysBefore: 0,
      needsDegree: false,
    },
    clerk: { startsAt: 10, hours: 8, daysBefore: 5 },
    regularWork: { onTimeHours: 2, missedDays: 2 },
    start: {
      moneyCents: 200,
      tickets: 1,
      haircutDays: 3,
      diplomaSteps: 5,
      degreeSteps: 0,
      food: 80,
      rest: 80,
      alcohol: 0,
    },
    // Food and rest change by work only.
    runDown: { fullFoodHours: 1e9, fullRestHours: 1e9 },
  });

  await openGame(page);
  const city = page.locator(".city");
  const clock = page.locator(".clock");
  const job = page.locator(".job");
  await expect(city).toHaveText("South City");
  await expect(clock).toHaveText("7:00 am");
  await expect(job).toHaveText("No job");

  // Ride straight to North City (the North door is the first door of South City station).
  await rideNorth(page);
  await expect(city).toHaveText("North City");

  // Walk left past clerk (closed) to packer and begin the first day.
  await page.keyboard.down("ArrowLeft");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return job.textContent();
      },
      { intervals: [50], timeout: 20_000 },
    )
    .toBe("PACKER 1/5 days, 0 missed, $50.00 due");
  await page.keyboard.up("ArrowLeft");

  await expect(clock).toHaveText("2:00 pm");
  await expect(job).toHaveText("PACKER 1/5 days, 0 missed, $50.00 due");
  await expect(page.getByLabel("Food")).toHaveAttribute("value", "50");
  await expect(page.getByLabel("Rest")).toHaveAttribute("value", "55");
  await expect(page.locator(".day")).toHaveText("Day 1, Monday");
  await expect(city).toHaveText("North City");
});
