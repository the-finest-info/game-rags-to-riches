import { expect, type Page, test } from "@playwright/test";
import { changeConfig } from "./config";

async function mountFolder(page: Page, folder: string): Promise<void> {
  const prefix = `/${folder}/`;
  await page.route(`**${prefix}**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/config.json")) {
      await route.fallback();
      return;
    }
    url.pathname = url.pathname.replace(prefix, "/");
    const response = await route.fetch({ url: url.toString() });
    await route.fulfill({ response });
  });
}

async function openFolderGame(page: Page, path: string): Promise<void> {
  await page.goto(path);
  const title = page.locator("#title");
  await expect(title).toContainText("new game");
  await page.keyboard.press("n");
  await expect(title).toBeHidden();
}

test("keeps saved games of two folders on the same address apart", async ({
  page,
}) => {
  const baseConfig = {
    bank: { interestPercent: 10 },
    goal: { moneyCents: 100000 },
    start: {
      moneyCents: 200,
      bankCents: 10000,
      food: 100,
      rest: 100,
      alcohol: 0,
    },
    runDown: { fullFoodHours: 1e9, fullRestHours: 1e9 },
  };

  await mountFolder(page, "one");
  await mountFolder(page, "two");
  await changeConfig(page, {
    ...baseConfig,
    time: { daytimeHourSeconds: 0.2, nightHourSeconds: 0.1 },
  });

  await openFolderGame(page, "/one/");
  await expect(page.locator(".day")).toHaveText("Day 2, Tuesday", {
    timeout: 10_000,
  });
  await expect(page.locator(".bank")).toHaveText("Bank $110.00");
  await expect(page.locator(".clock")).not.toHaveText("7:00 am");

  // Slow down the clock so 7:00 am stays readable after continuing.
  await page.unroute("**/config.json");
  await changeConfig(page, {
    ...baseConfig,
    time: { daytimeHourSeconds: 60, nightHourSeconds: 60 },
  });

  // The other folder on the same address does not see the saved game of /one/.
  await page.goto("/two/");
  const title = page.locator("#title");
  await expect(title).toBeVisible();
  await expect(title).toContainText("N new game");
  await expect(title).not.toContainText("continue");

  // Returning to /one/ and /one/index.html still offers the saved game of /one/.
  await page.goto("/one/");
  await expect(title).toBeVisible();
  await expect(title).toContainText("C continue: Day 2, Tuesday, N new game");

  await page.goto("/one/index.html");
  await expect(title).toBeVisible();
  await expect(title).toContainText("C continue: Day 2, Tuesday, N new game");

  await page.keyboard.press("c");
  await expect(title).toBeHidden();
  await expect(page.locator(".day")).toHaveText("Day 2, Tuesday");
  await expect(page.locator(".clock")).toHaveText("7:00 am");
  await expect(page.locator(".bank")).toHaveText("Bank $110.00");
});
