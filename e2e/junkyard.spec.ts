import { expect, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

test("the dog of the junkyard gets a bone and the character bottles", async ({
  page,
}) => {
  await changeConfig(page, {
    walking: { speedPixelsPerSecond: 100 },
    doorway: { enterDurationSeconds: 0.2, insideDurationSeconds: 0.2 },
    // The shops on the way are closed.
    butcher: { opensAt: 20, closesAt: 21 },
    foodShop: { opensAt: 20, closesAt: 21 },
    bottles: { carryLimit: 6 },
    junkyard: { bottles: 3 },
    start: { bottles: 1, bones: 1 },
  });
  await openGame(page);
  const bones = page.locator(".bones");
  const bottles = page.locator(".bottles");
  await expect(bones).toHaveText("Bones 1");
  await expect(bottles).toHaveText("Bottles 1");

  await page.keyboard.down("ArrowLeft");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return bones.textContent();
      },
      { intervals: [50], timeout: 15_000 },
    )
    .toBe("Bones 0");
  await page.keyboard.up("ArrowLeft");
  await expect(bottles).toHaveText("Bottles 4");
});
