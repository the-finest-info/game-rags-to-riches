import { expect, type Page, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

async function useStation(page: Page, walk: string, tickets: number) {
  await page.keyboard.down(walk);
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return page.locator(".tickets").textContent();
      },
      { intervals: [50], timeout: 15_000 },
    )
    .toBe(`Subway tickets ${tickets}`);
  await page.keyboard.up(walk);
}

test("the character rides to a job, reads the profile and works for pay", async ({
  page,
}) => {
  await changeConfig(page, {
    walking: { speedPixelsPerSecond: 140 },
    time: { daytimeHourSeconds: 60 },
    doorway: { enterDurationSeconds: 0.01 },
    subway: {
      ticketPriceCents: 200,
      purchaseDurationSeconds: 0.1,
      rideDurationSeconds: 0.2,
    },
    work: { durationSeconds: 0.5 },
    // Shops on the way are closed at 7 am.
    allNightStore: { opensAt: 20, closesAt: 21 },
    liquorStore: { opensAt: 20, closesAt: 21 },
    snackBar: { opensAt: 20, closesAt: 21 },
    washCars: {
      opensAt: 7,
      closesAt: 20,
      title: "WASH CARS",
      hours: 3,
      payCents: 900,
      food: 18,
      rest: 16,
      isHard: false,
    },
    start: {
      moneyCents: 200,
      tickets: 0,
      haircutDays: 3,
      food: 80,
      rest: 80,
      alcohol: 0,
    },
    // Food and rest change by the job only.
    runDown: { fullFoodHours: 1e9, fullRestHours: 1e9 },
  });

  await openGame(page);
  const city = page.locator(".city");
  const clock = page.locator(".clock");
  const money = page.locator(".money");
  await expect(city).toHaveText("South City");
  await expect(clock).toHaveText("7:00 am");
  await expect(money).toHaveText("Cash $2.00");

  // Buy a ticket and ride to West City.
  await useStation(page, "ArrowRight", 1);
  await expect(money).toHaveText("Cash $0.00");
  await useStation(page, "ArrowLeft", 0);
  await expect(city).toHaveText("West City");

  // Walk left to the petrol station and open the job profile without pressing ArrowUp twice.
  const profile = page.getByRole("status").filter({ hasText: "WASH CARS" });
  await page.keyboard.down("ArrowLeft");
  await expect
    .poll(
      async () => {
        if ((await profile.count()) > 0) {
          return true;
        }
        await page.keyboard.press("ArrowUp");
        return profile.waitFor({ timeout: 60 }).then(
          () => true,
          () => false,
        );
      },
      { intervals: [10], timeout: 20_000 },
    )
    .toBe(true);
  await page.keyboard.up("ArrowLeft");

  await expect(profile).toBeVisible();
  await expect(profile).toContainText("3 hours, $9.00, easy job");
  await expect(profile).toContainText("Takes 18% food and 16% rest");
  await expect(profile).toContainText("↑ take the job");
  await expect(profile).toContainText("↓ leave");
  const street = await page.locator("#street").boundingBox();
  const box = await profile.boundingBox();
  expect(box?.y).toBeGreaterThan(street?.y ?? Infinity);
  expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThan(
    (street?.y ?? 0) + (street?.height ?? 0),
  );
  await expect(clock).toHaveText("7:00 am");
  await expect(money).toHaveText("Cash $0.00");

  await page.keyboard.press("ArrowUp");
  await expect(profile).toHaveCount(0);
  await expect(clock).toHaveText("10:00 am", { timeout: 10_000 });
  await expect(money).toHaveText("Cash $9.00");
  await expect(page.getByLabel("Food")).toHaveAttribute("value", "62");
  await expect(page.getByLabel("Rest")).toHaveAttribute("value", "64");
  await expect(page.locator(".day")).toHaveText("Day 1, Monday");
  await expect(city).toHaveText("West City");
});
