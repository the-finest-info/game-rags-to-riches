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

test("the character goes to the high school for the last missing day and gets the diploma", async ({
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
    work: { durationSeconds: 0.3 },
    news: { durationSeconds: 10 },
    // Shops on the way are closed at 7 am.
    allNightStore: { opensAt: 20, closesAt: 21 },
    restaurant: { opensAt: 20, closesAt: 21 },
    highSchool: {
      startsAt: 7,
      hours: 7,
      onTimeHours: 2,
      steps: 5,
      food: 35,
      rest: 30,
    },
    start: {
      moneyCents: 200,
      tickets: 0,
      haircutDays: 0,
      diplomaSteps: 4,
      degreeSteps: 0,
      food: 80,
      rest: 80,
      alcohol: 0,
    },
    // Food and rest change by school only.
    runDown: { fullFoodHours: 1e9, fullRestHours: 1e9 },
  });

  await openGame(page);
  const city = page.locator(".city");
  const clock = page.locator(".clock");
  const highSchool = page.locator(".high-school");
  const college = page.locator(".college");
  await expect(city).toHaveText("South City");
  await expect(clock).toHaveText("7:00 am");
  await expect(highSchool).toHaveText("High school 4/5");
  await expect(college).toHaveText("College 0/3");

  // Buy a ticket and ride to West City.
  await useStation(page, "ArrowRight", 1);
  await useStation(page, "ArrowLeft", 0);
  await expect(city).toHaveText("West City");

  // Walk right from the station to the high school and enter it.
  await page.keyboard.down("ArrowRight");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return highSchool.textContent();
      },
      { intervals: [50], timeout: 20_000 },
    )
    .toBe("High school 5/5");
  await page.keyboard.up("ArrowRight");

  const news = page
    .getByRole("status")
    .filter({ hasText: "You have the high school diploma!" });
  await expect(news).toBeVisible();
  const street = await page.locator("#street").boundingBox();
  const box = await news.boundingBox();
  expect(box?.y).toBeGreaterThan(street?.y ?? Infinity);
  expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThan(
    (street?.y ?? 0) + (street?.height ?? 0),
  );

  await expect(clock).toHaveText("2:00 pm");
  await expect(highSchool).toHaveText("High school 5/5");
  await expect(college).toHaveText("College 0/3");
  await expect(page.getByLabel("Food")).toHaveAttribute("value", "45");
  await expect(page.getByLabel("Rest")).toHaveAttribute("value", "50");
  await expect(page.locator(".day")).toHaveText("Day 1, Monday");
  await expect(city).toHaveText("West City");
});
