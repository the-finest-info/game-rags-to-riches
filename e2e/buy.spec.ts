import { expect, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

test("the character buys a ticket at the station", async ({ page }) => {
  await changeConfig(page, {
    subway: { ticketPriceCents: 150, purchaseDurationSeconds: 0.2 },
    walking: { speedPixelsPerSecond: 100 },
    // The store on the way is closed.
    allNightStore: { opensAt: 20, closesAt: 21 },
    // Without a ticket the doors on the way do not let the character in.
    start: { tickets: 0 },
  });
  await openGame(page);
  const tickets = page.locator(".tickets");
  const money = page.locator(".money");
  await expect(tickets).toHaveText("Subway tickets 0");
  await expect(money).toHaveText("Cash $2.00");

  await page.keyboard.down("ArrowRight");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return tickets.textContent();
      },
      { intervals: [50], timeout: 15_000 },
    )
    .toBe("Subway tickets 1");
  await page.keyboard.up("ArrowRight");
  await expect(money).toHaveText("Cash $0.50");
});
