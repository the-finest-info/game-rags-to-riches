import { expect, type Page, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

/** Walks and presses the arrow up again and again until the tickets show a number. */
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

test("the character buys a ticket and rides to West City", async ({ page }) => {
  await changeConfig(page, {
    // The store on the way is closed.
    allNightStore: { opensAt: 20, closesAt: 21 },
    subway: { purchaseDurationSeconds: 0.2, rideDurationSeconds: 3 },
    doorway: { enterDurationSeconds: 0.3 },
    start: { tickets: 0 },
  });
  await openGame(page);
  const city = page.locator(".city");
  await expect(city).toHaveText("South City");
  await expect(page.locator(".tickets")).toHaveText("Subway tickets 0");
  await expect(page.locator(".money")).toHaveText("Cash $2.00");

  await useStation(page, "ArrowRight", 1);
  await expect(page.locator(".money")).toHaveText("Cash $0.00");
  await expect(city).toHaveText("South City");

  // The door to West City is the first one to the left of the window.
  await useStation(page, "ArrowLeft", 0);
  await expect(city).toHaveText("");
  await expect(city).toHaveText("West City");
  await expect(page.locator(".tickets")).toHaveText("Subway tickets 0");
  await expect(page.locator(".money")).toHaveText("Cash $0.00");
});
