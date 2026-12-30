import { expect, type Page, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

/** Whether the brown coat of the character is in the middle of the picture. */
function characterIsSeen(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    const pixels = canvas
      ?.getContext("2d")
      ?.getImageData(canvas.width / 2 - 8, 80, 16, 65).data;
    for (let i = 0; pixels && i < pixels.length; i += 4) {
      if (
        pixels[i] === 0x8c &&
        pixels[i + 1] === 0x5a &&
        pixels[i + 2] === 0x2f
      ) {
        return true;
      }
    }
    return false;
  });
}

test("the character goes into a building and comes out again", async ({
  page,
}) => {
  // The visit is longer than an hour, and the night is far away.
  await changeConfig(page, {
    time: { daytimeHourSeconds: 1 },
    doorway: { enterDurationSeconds: 0.3, insideDurationSeconds: 3 },
  });
  await openGame(page);
  await expect(page.locator(".keys")).toContainText("↑ go in or buy");
  await expect.poll(() => characterIsSeen(page)).toBe(true);

  await page.keyboard.down("ArrowRight");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return characterIsSeen(page);
      },
      { intervals: [50], timeout: 10_000 },
    )
    .toBe(false);
  await page.keyboard.up("ArrowRight");
  const clock = page.locator(".clock");
  const before = await clock.textContent();
  await expect(page.locator(".city")).toHaveText("South City");

  // The clock goes on while the character is still inside.
  await expect(clock).not.toHaveText(before ?? "");
  expect(await characterIsSeen(page)).toBe(false);

  await expect
    .poll(() => characterIsSeen(page), { intervals: [100], timeout: 10_000 })
    .toBe(true);
});
