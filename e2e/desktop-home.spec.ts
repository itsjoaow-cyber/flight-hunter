import { expect, test } from "@playwright/test";
import { exactSearch } from "./helpers";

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
    // Surprise me sits inside the single rail panel (1px border + 24px padding), whose right edge is at 1400.
    expect(Math.round(surprise.x + surprise.width)).toBe(1375);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  });

  test("demo mode: deal feed and calendar show only labelled sample fares", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/");
    const feed = page.locator("section", { has: page.getByRole("heading", { name: /Deal feed/ }) });
    await expect(feed.locator("#home-feed-title").getByText("Sample data", { exact: true })).toBeVisible();
    const rows = feed.locator("article");
    expect(await rows.count()).toBeGreaterThan(0);
    for (const row of await rows.all()) {
      await expect(row).toContainText(/sample/i);
      // Compact table rows like the frame's feed (about 66px there), not stacked cards.
      expect((await row.boundingBox())!.height).toBeLessThanOrEqual(76);
    }
    const cal = page.locator("section", { has: page.getByRole("heading", { name: "Price calendar" }) });
    await expect(cal.getByText("Sample data", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /Search this trip/ })).toHaveAttribute("href", /origin=NYC&to=LIS/);
    // Fare chart in the frame's price-history slot: labelled sample, never "price history" or a savings claim.
    const trend = page.locator("section", { has: page.getByRole("heading", { name: /Fares by day/ }) });
    await expect(trend.getByText("Sample data", { exact: true })).toBeVisible();
    await expect(trend).not.toContainText(/below similar|price history/i);
  });

  test("demo mode: the Search this trip amount keeps a visible sample qualifier without relying on the demo banner", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/");
    // The demo banner sits in the sticky header, so hide it: the amount has to carry its own sample label.
    const banner = page.getByText(/Demo mode: sample fares/).first();
    await banner.evaluate((el) => ((el as HTMLElement).style.display = "none"));
    await expect(banner).toBeHidden();
    const cta = page.getByRole("link", { name: /Search this trip/ });
    await cta.scrollIntoViewIfNeeded();
    const price = cta.getByTestId("trip-cta-price");
    await expect(price.getByText(/^from \$\d/)).toBeVisible();
    const qualifier = price.getByText("sample data", { exact: true });
    await expect(qualifier).toBeVisible();
    await expect(qualifier).toBeInViewport();
    expect((await qualifier.boundingBox())!.width).toBeGreaterThan(20);
  });

  test("1440 rail: calendar, Surprise me, fare chart and Search this trip fit in one panel inside the 1024 frame", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/");
    const cta = (await page.getByRole("link", { name: /Search this trip/ }).boundingBox())!;
    expect(cta.y + cta.height).toBeLessThanOrEqual(1024);
    const rail = page.getByRole("heading", { name: "Price calendar" }).locator("xpath=ancestor::div[contains(@class,'xl:rounded-panel')][1]");
    const r = (await rail.boundingBox())!;
    expect(Math.round(r.x + r.width)).toBe(1400);
    expect(cta.y).toBeGreaterThan(r.y);
    expect(cta.y + cta.height).toBeLessThan(r.y + r.height);
    // Weekend Hunter stays reachable on desktop, below the frame.
    await expect(page.getByRole("link", { name: /Weekend Hunter/ })).toBeVisible();
  });

  test("1440 search panel: From/To come first as large codes either side of a centred swap, then the white CTA", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/");
    const form = page.locator('form[action="/search"]');
    for (const [id, q] of [["#origin", "NYC"], ["#to-add", "LIS"]]) {
      await form.locator(id).click();
      await page.keyboard.type(q);
      await expect(page.getByRole("option").first()).toBeVisible();
      await page.keyboard.press("Enter");
    }
    const from = (await form.locator("#origin").boundingBox())!;
    const to = (await form.locator("#to-0").boundingBox())!;
    const swap = (await form.getByRole("button", { name: "Swap origin and destination" }).boundingBox())!;
    const panel = (await form.boundingBox())!;
    // Codes sit on one row, flush with the panel's left and right content edges, inside the panel.
    expect(Math.abs(from.y - to.y)).toBeLessThan(2);
    expect(Math.round(from.x)).toBe(Math.round(panel.x));
    expect(Math.round(to.x + to.width)).toBe(Math.round(panel.x + panel.width));
    await expect(form.locator("#origin")).toContainText("NYC");
    await expect(form.locator("#to-0")).toContainText("LIS");
    // Swap is centred between the two columns.
    expect(Math.abs(swap.x + swap.width / 2 - (panel.x + panel.width / 2))).toBeLessThan(2);
    // From/To come before the trip-type toggle in the DOM, so focus order matches the layout.
    const order = await form.evaluate((f) => {
      const o = f.querySelector("#origin")!, t = f.querySelector('input[name="tripType"]')!;
      return o.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING;
    });
    expect(order).toBeTruthy();
    // White CTA pill (Concept C --cta = --ink).
    const bg = await form.getByRole("button", { name: "Search flights" }).evaluate((b) => getComputedStyle(b).backgroundColor);
    expect(bg).toBe("rgb(245, 248, 252)");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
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

  test("panel foot: shortlisted fares (signed out empty state, then the newest saved fare with its labels)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/");
    const block = page.getByRole("region", { name: "Shortlisted fares" });
    await expect(block.getByRole("link", { name: "Sign in" })).toBeVisible();
    await expect(block).not.toContainText(/\$\d/);
    // Under the search panel's CTA, inside the 440px panel.
    const cta = (await page.getByRole("button", { name: "Search flights" }).boundingBox())!;
    const b = (await block.boundingBox())!;
    expect(b.y).toBeGreaterThan(cta.y + cta.height);
    expect(Math.round(b.x)).toBe(65);
    expect(Math.round(b.width)).toBe(390);

    await page.goto(`/login?next=${encodeURIComponent(exactSearch())}`);
    await page.getByRole("button", { name: /Ana \(demo\)/ }).click();
    const fareForm = page.locator("form").filter({ has: page.getByLabel("Save to") }).first();
    await fareForm.getByRole("button", { name: "Save", exact: true }).click();
    await expect(fareForm.getByRole("status")).toBeVisible();
    await page.goto("/");
    const card = block.locator('a[href^="/deals/"]');
    await expect(card).toBeVisible();
    await expect(card).toContainText("Sample data");
    await expect(card).toContainText("as shortlisted");
    await expect(block).not.toContainText(/tracked|below similar/i);
    await expect(block.getByRole("link", { name: "View all" })).toHaveAttribute("href", "/saved#sl");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  });

  test("below xl the shortlist block is hidden (Team C lane unchanged)", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Shortlisted fares" })).toBeHidden();
  });
});
