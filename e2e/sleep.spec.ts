import { expect, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

test("the character sleeps in a hostel until the morning", async ({ page }) => {
  // The way to the hostel is long.
  test.setTimeout(45_000);
  await changeConfig(page, {
    time: { daytimeHourSeconds: 0.3, nightHourSeconds: 30 },
    doorway: { enterDurationSeconds: 0.2 },
    // On the way the store is closed, and the station has nothing to offer.
    allNightStore: { opensAt: 10, closesAt: 11 },
    subway: { ticketPriceCents: 99999 },
    sleep: { durationSeconds: 2 },
    hostel: { priceCents: 150, restPerHour: 2 },
    start: { rest: 25, tickets: 0 },
    // The rest changes by the sleep only, and nobody starves on the way.
    runDown: { fullFoodHours: 1e9, fullRestHours: 1e9 },
  });
  await openGame(page);
  const money = page.locator(".money");
  await expect(money).toHaveText("Cash $2.00");
  await expect(page.locator(".clock")).toHaveText("8:00 pm", {
    timeout: 15_000,
  });

  await page.keyboard.down("ArrowRight");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return money.textContent();
      },
      { intervals: [50], timeout: 25_000 },
    )
    .toBe("Cash $0.50");
  // Looks at every picture, because the hours of the day are short.
  const morning = page.waitForFunction(
    () => {
      const text = (selector: string) =>
        document.querySelector(selector)?.textContent ?? "";
      return text(".day") === "Day 2, Tuesday"
        ? {
            clock: text(".clock"),
            money: text(".money"),
            rest: Number(
              document.querySelector(".rest meter")?.getAttribute("value"),
            ),
          }
        : null;
    },
    undefined,
    { polling: "raf", timeout: 10_000 },
  );
  await page.keyboard.up("ArrowRight");
  const values = await (await morning).jsonValue();
  const { rest, ...others } = values ?? { rest: 0 };
  expect(others).toEqual({ clock: "7:00 am", money: "Cash $0.50" });
  // Eleven hours at most, less the way to the door; the meter rounds up.
  expect(rest).toBeGreaterThan(25 + 2 * 9);
  expect(rest).toBeLessThanOrEqual(25 + 2 * 11);
});
