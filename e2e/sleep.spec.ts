import { expect, test } from "@playwright/test";
import { changeConfig } from "./config";

test("the character sleeps in a hostel until the morning", async ({ page }) => {
  await changeConfig(page, {
    time: { daytimeHourSeconds: 0.3, nightHourSeconds: 5 },
    doorway: { enterDurationSeconds: 0.2 },
    sleep: { durationSeconds: 0.5 },
    hostel: { priceCents: 150, restPerHour: 2 },
    start: { rest: 25 },
  });
  await page.goto("/");
  const money = page.locator(".money");
  await expect(money).toHaveText("Money $2.00");
  await expect(page.locator(".clock")).toHaveText("8:00 pm", {
    timeout: 15_000,
  });

  await page.keyboard.down("ArrowLeft");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return money.textContent();
      },
      { intervals: [50], timeout: 15_000 },
    )
    .toBe("Money $0.50");
  await page.keyboard.up("ArrowLeft");

  // Looks at every picture, because the hours of the day are short.
  const morning = await page.waitForFunction(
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
  const { rest, ...others } = (await morning.jsonValue()) ?? { rest: 0 };
  expect(others).toEqual({ clock: "7:00 am", money: "Money $0.50" });
  // Eleven hours at most, less the way to the door.
  expect(rest).toBeGreaterThan(25 + 2 * 9);
  expect(rest).toBeLessThan(25 + 2 * 11);
});
