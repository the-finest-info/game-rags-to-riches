import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";

type Values = Record<string, Record<string, unknown>>;

const NOBODY = { dayChancePercent: 0, nightChancePercent: 0 };

/** Lets the game load the delivered configuration without enemies and with some values changed. */
export async function changeConfig(page: Page, changes: Values): Promise<void> {
  const config = JSON.parse(
    readFileSync("public/config.json", "utf8"),
  ) as Values;
  for (const enemy of ["robber", "police", "taxCollector"]) {
    config[enemy] = { ...config[enemy], ...NOBODY };
  }
  for (const [group, values] of Object.entries(changes)) {
    config[group] = { ...config[group], ...values };
  }
  await page.route("**/config.json", (route) =>
    route.fulfill({ json: config }),
  );
}

/** Loads the page and starts a new game from the title screen. */
export async function openGame(page: Page): Promise<void> {
  await page.goto("/");
  const title = page.locator("#title");
  await expect(title).toContainText("new game");
  await page.keyboard.press("n");
  await expect(title).toBeHidden();
}
