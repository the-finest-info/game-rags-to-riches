import { expect, test } from "@playwright/test";

test("the title picture is loaded and decoded", async ({ page }) => {
  await page.goto("/");
  const image = page.locator("#title img");
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute("alt", "Rags to Riches");
  const size = await image.evaluate((el: HTMLImageElement) => ({
    complete: el.complete,
    width: el.naturalWidth,
    height: el.naturalHeight,
  }));
  expect(size).toEqual({ complete: true, width: 320, height: 208 });
});

test("missing artwork is named and the game does not start", async ({
  page,
}) => {
  await page.route(/artwork[^/]*\.png$/, (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("artwork");
  await expect(page.locator("canvas")).toHaveCount(0);
});
