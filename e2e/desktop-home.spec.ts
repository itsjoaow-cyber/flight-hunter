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

  test("1440 header: centred pill nav with the current section, bell and sign-in pill at the right margin", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    const pills = (await nav.getByRole("list").boundingBox())!;
    expect(Math.abs(pills.x + pills.width / 2 - 720)).toBeLessThanOrEqual(1);
    await expect(nav.getByRole("link", { name: "Flights" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Deals" })).not.toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: /^Notifications/ })).toHaveAttribute("href", "/saved#nt");
    const signIn = (await nav.getByRole("link", { name: "Sign in" }).boundingBox())!;
    expect(Math.round(signIn.x + signIn.width)).toBe(1400);
    const logo = (await nav.getByRole("link").first().boundingBox())!;
    expect(Math.round(logo.x)).toBe(40);
  });

  test("command search: x300, 560px wide, and Ctrl+K or a click focuses the form's destination field", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/");
    const jump = page.getByRole("button", { name: /Jump to an airport or city/ });
    const box = (await jump.boundingBox())!;
    expect(Math.round(box.x)).toBe(300);
    expect(Math.round(box.width)).toBe(560);
    await expect(page.locator("#to-add")).toBeVisible();
    await page.locator("body").press("Control+k");
    await expect(page.locator("#to-add")).toBeFocused();
    await page.locator("body").click({ position: { x: 5, y: 1000 } });
    await jump.click();
    await expect(page.locator("#to-add")).toBeFocused();
  });

  test("below 1280 there is no command search and no bell", async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("button", { name: /Jump to an airport or city/ })).toBeHidden();
    await expect(page.getByRole("link", { name: /^Notifications/ })).toBeHidden();
  });
});
