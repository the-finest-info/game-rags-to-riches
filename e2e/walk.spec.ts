import { readdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

async function useConfig(page: Page, config: unknown): Promise<void> {
  await page.route("**/config.json", (route) =>
    route.fulfill({ json: config }),
  );
}

test("the character walks while the key is held", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".city")).toHaveText("South City");
  await expect(page.locator(".keys")).toHaveText("← → walk");
  const street = page.locator("canvas");
  const start = await street.screenshot();

  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(1000);
  expect((await street.screenshot()).equals(start)).toBe(false);

  await page.keyboard.up("ArrowRight");
  // The character stands once two pictures in a row are the same; while it walks they differ.
  let stopped = await street.screenshot();
  await expect
    .poll(async () => {
      const before = stopped;
      await page.waitForTimeout(250);
      stopped = await street.screenshot();
      return stopped.equals(before);
    })
    .toBe(true);
  expect(stopped.equals(start)).toBe(false);
  await page.waitForTimeout(500);
  expect((await street.screenshot()).equals(stopped)).toBe(true);
});

test("a changed walking speed applies after a reload", async ({ page }) => {
  const city = page.locator(".city");
  await page.goto("/");
  await expect(city).toHaveText("South City");
  await page.keyboard.down("ArrowLeft");
  await page.waitForTimeout(1500);
  await expect(city).toHaveText("South City");
  await page.keyboard.up("ArrowLeft");

  await useConfig(page, { walking: { speedPixelsPerSecond: 800 } });
  await page.reload();
  await expect(city).toHaveText("South City");
  await page.keyboard.down("ArrowLeft");
  // Looks at every picture, so that the short way over open land is not missed.
  await page.waitForFunction(
    () => document.querySelector(".city")?.textContent === "",
    undefined,
    { polling: "raf", timeout: 10_000 },
  );
  await page.keyboard.up("ArrowLeft");
});

test("a wrong value is named and the game does not start", async ({ page }) => {
  await useConfig(page, { walking: { speedPixelsPerSecond: "fast" } });
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText(
    "walking.speedPixelsPerSecond",
  );
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("the build holds only the game", () => {
  const files = readdirSync("dist", { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name.replace(/-[\w-]{8}\./, "."));
  expect(files.sort()).toEqual([
    "config.json",
    "index.css",
    "index.html",
    "index.js",
  ]);
});
