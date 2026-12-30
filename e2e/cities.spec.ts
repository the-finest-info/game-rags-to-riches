import { expect, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

test("the character walks once around through all cities", async ({ page }) => {
  test.setTimeout(90_000);
  // Open land takes longer than what the game makes up after a slow picture, so that none is missed.
  await changeConfig(page, { walking: { speedPixelsPerSecond: 1500 } });
  await openGame(page);
  await expect(page.locator(".city")).toHaveText("South City");

  await page.keyboard.down("ArrowRight");
  const names = await page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const seen: string[] = [];
        const look = () => {
          const name = document.querySelector(".city")?.textContent ?? "";
          if (name !== seen.at(-1)) {
            seen.push(name);
          }
          if (seen.length === 9) {
            resolve(seen);
          } else {
            requestAnimationFrame(look);
          }
        };
        look();
      }),
  );
  await page.keyboard.up("ArrowRight");
  expect(names).toEqual([
    "South City",
    "",
    "West City",
    "",
    "East City",
    "",
    "North City",
    "",
    "South City",
  ]);
});
