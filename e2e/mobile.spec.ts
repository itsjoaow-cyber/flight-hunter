import { expect, test } from "@playwright/test";
import { exactSearch } from "./helpers";

const noHorizontalOverflow = async (page: import("@playwright/test").Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

test("home, search results, Surprise Me and Weekend Hunter fit a phone screen", async ({ page }) => {
  for (const path of ["/", exactSearch(), "/surprise?origin=NYC", "/weekends?origin=NYC"]) {
    await page.goto(path);
    await noHorizontalOverflow(page);
  }
  await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
});

test("autocomplete list stays on screen on a phone", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "From" }).fill("Paris");
  const list = page.getByRole("listbox");
  await expect(list).toBeVisible();
  const box = await list.boundingBox();
  const width = page.viewportSize()!.width;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
});
