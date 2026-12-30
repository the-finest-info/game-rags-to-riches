import { expect, type Page, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

interface Hour {
  readonly day: string;
  readonly clock: string;
  /** Brightness of the sky. */
  readonly sky: number;
}

/** Watches every picture in the page itself until day 2 begins, so that no hour is missed. */
function watchFirstDay(page: Page): Promise<Hour[]> {
  return page.evaluate(
    () =>
      new Promise<Hour[]>((resolve) => {
        const hours: Hour[] = [];
        const look = () => {
          const text = (selector: string) =>
            document.querySelector(selector)?.textContent ?? "";
          const pixel = document
            .querySelector("canvas")
            ?.getContext("2d")
            ?.getImageData(0, 0, 1, 1).data ?? [0, 0, 0];
          const hour = {
            day: text(".day"),
            clock: text(".clock"),
            sky: pixel[0] + pixel[1] + pixel[2],
          };
          if (hour.clock !== hours.at(-1)?.clock) {
            hours.push(hour);
          }
          if (hour.day.startsWith("Day 2,")) {
            resolve(hours);
          } else {
            requestAnimationFrame(look);
          }
        };
        requestAnimationFrame(look);
      }),
  );
}

test("the night falls and a new day begins", async ({ page }) => {
  // Longer than what the game makes up after a slow picture, so that every hour is drawn.
  await changeConfig(page, {
    time: { daytimeHourSeconds: 0.3, nightHourSeconds: 0.3 },
    // Nobody starves while the day passes.
    runDown: { fullFoodHours: 1e9, fullRestHours: 1e9 },
  });
  await openGame(page);
  await expect(page.locator(".clock")).not.toBeEmpty();
  const hours = await watchFirstDay(page);
  const at = (clock: string) => {
    const hour = hours.filter((candidate) => candidate.clock === clock).at(-1);
    if (!hour) {
      throw new Error(`the clock never showed ${clock}`);
    }
    return hour;
  };

  const evening = at("7:00 pm");
  const night = at("8:00 pm");
  const early = at("6:00 am");
  const morning = at("7:00 am");
  expect(night.sky).toBeLessThan(evening.sky / 2);
  expect(early.sky).toBe(night.sky);
  expect(morning.sky).toBe(evening.sky);
  expect(at("12:00 am").day).toBe("Day 1, Monday");
  expect(early.day).toBe("Day 1, Monday");
  expect(morning.day).toBe("Day 2, Tuesday");
});

test("the values of the start are shown", async ({ page }) => {
  await openGame(page);
  await expect(page.locator(".day")).toHaveText("Day 1, Monday");
  await expect(page.locator(".clock")).toHaveText("7:00 am");
  await expect(page.locator(".money")).toHaveText("Cash $2.00");
  await expect(page.getByLabel("Food")).toBeVisible();
});
