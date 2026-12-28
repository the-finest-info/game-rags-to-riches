import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

type Values = Record<string, Record<string, unknown>>;

/** Lets the game load the delivered configuration with some values changed. */
export async function changeConfig(page: Page, changes: Values): Promise<void> {
  const config = JSON.parse(
    readFileSync("public/config.json", "utf8"),
  ) as Values;
  for (const [group, values] of Object.entries(changes)) {
    config[group] = { ...config[group], ...values };
  }
  await page.route("**/config.json", (route) =>
    route.fulfill({ json: config }),
  );
}
