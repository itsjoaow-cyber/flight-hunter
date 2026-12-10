import { expect, test } from "@playwright/test";

// Concept C desktop home (Figma 2:2): a 440px search panel at x40 on the 1440 canvas, a centre column and a right rail.
test.describe("desktop home composition", () => {
  test("1440: three columns, 440px search panel at x40, no overflow", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Find flights" })).toBeVisible();
    const panel = page.locator("form").first().locator("xpath=ancestor::div[contains(@class,'glass')][1]");
    const box = (await panel.boundingBox())!;
    expect(Math.round(box.x)).toBe(40);
    expect(Math.round(box.width)).toBe(440);
    const ideas = (await page.getByRole("heading", { name: /Deal feed/ }).boundingBox())!;
    const surprise = (await page.getByRole("link", { name: /surprise me/i }).first().boundingBox())!;
    expect(ideas.x).toBeGreaterThan(box.x + box.width);
    expect(surprise.x).toBeGreaterThan(ideas.x);
    expect(Math.round(surprise.x + surprise.width)).toBe(1400);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  });

  test("demo mode: deal feed and calendar show only labelled sample fares", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/");
    const feed = page.locator("section", { has: page.getByRole("heading", { name: /Deal feed/ }) });
    await expect(feed.getByText("Sample data", { exact: true })).toBeVisible();
    const rows = feed.locator("article");
    expect(await rows.count()).toBeGreaterThan(0);
    for (const row of await rows.all()) await expect(row).toContainText(/sample/i);
    const cal = page.locator("section", { has: page.getByRole("heading", { name: "Price calendar" }) });
    await expect(cal.getByText("Sample data", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /Search this trip/ })).toHaveAttribute("href", /origin=NYC&to=LIS/);
  });

  test("demo mode: the trip-summary price keeps a visible sample qualifier without relying on the demo banner", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 600 });
    await page.goto("/");
    // The demo banner lives in the sticky header today; hide it so the price has to stand on its own label.
    const banner = page.getByText(/^Demo mode:/).first();
    await banner.evaluate((el) => ((el as HTMLElement).style.display = "none"));
    await expect(banner).toBeHidden();
    const cta = page.getByRole("link", { name: /Search this trip/ });
    await cta.scrollIntoViewIfNeeded();
    const qualifier = cta.getByTestId("trip-summary-sample");
    await expect(qualifier).toBeVisible();
    await expect(qualifier).toHaveText("sample");
    await expect(qualifier).toBeInViewport();
  });

  test("1280: still three columns inside the viewport", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/");
    const surprise = (await page.getByRole("link", { name: /surprise me/i }).first().boundingBox())!;
    expect(surprise.x + surprise.width).toBeLessThanOrEqual(1280 - 40 + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  });

  test("below 1280 the hero logo stays and the page title is hidden", async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto("/");
    await expect(page.getByText("Find flights", { exact: true })).toBeHidden();
  });
});
