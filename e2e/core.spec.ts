import { expect, test } from "@playwright/test";
import { exactSearch } from "./helpers";

test.describe("search", () => {
  test("home page offers search and Surprise Me", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("combobox", { name: "From" })).toBeVisible();
    await expect(page.getByRole("link", { name: /surprise me/i }).first()).toBeVisible();
    await expect(page.getByText(/demo mode/i).first()).toBeVisible();
  });

  test("autocomplete: typo, metro code and keyboard selection", async ({ page }) => {
    await page.goto("/");
    const from = page.getByRole("combobox", { name: "From" });
    await from.fill("frankfrut");
    await expect(page.getByRole("option", { name: /Frankfurt/ }).first()).toBeVisible();
    await from.fill("NYC");
    const first = page.getByRole("listbox").getByRole("option").first();
    await expect(first).toContainText("New York — All airports");
    await from.press("Enter");
    await expect(page.getByRole("button", { name: /From: New York — All airports, NYC/ })).toBeVisible();
  });

  test("exact search shows labelled sample fares from the metro's real airports", async ({ page }) => {
    await page.goto(exactSearch());
    await expect(page.getByText("Sample data.", { exact: false })).toBeVisible();
    await expect(page.getByTestId("searched-places")).toContainText("JFK, LGA, EWR");
    await expect(page.getByText(/Sample/).first()).toBeVisible();
  });

  test("find cheaper dates: a batch fills cells and the count moves on", async ({ page }) => {
    await page.goto(exactSearch());
    const grid = page.getByTestId("date-matrix");
    await grid.getByRole("button", { name: "Find cheaper dates" }).click();
    await expect(grid.getByText(/combinations checked/)).toBeVisible();
    const before = await grid.getByText(/combinations checked/).textContent();
    await grid.getByRole("button", { name: /Check \d+ more date/ }).click();
    await expect(grid.getByText(/combinations checked/)).not.toHaveText(before ?? "");
  });

  test("?flex runs one batch and is removed from the address", async ({ page }) => {
    await page.goto(exactSearch({ flex: "1" }));
    await expect(page.getByTestId("date-matrix").getByText(/combinations checked/)).toBeVisible();
    await expect(page).not.toHaveURL(/flex=/);
  });

  test("an impossible date is rejected, not rolled over", async ({ page }) => {
    await page.goto(exactSearch({ depart: "2027-02-30", return: "2027-03-05" }));
    await expect(page.getByRole("heading", { name: "Refine your search" })).toBeVisible();
  });
});

test.describe("Surprise Me", () => {
  test("ranks sample destinations by price and filters by view", async ({ page }) => {
    await page.goto("/surprise?origin=NYC&adults=2");
    await expect(page.getByText("Sample data.", { exact: false })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your cheapest escape" })).toBeVisible();
    const prices = await page.getByTestId("surprise-results").locator("li p.font-display").allTextContents();
    const values = prices.map((p) => Number(p.replace(/[^0-9.]/g, ""))).filter((n) => n > 0);
    expect(values.length).toBeGreaterThan(2);
    expect([...values].sort((a, b) => a - b)).toEqual(values);
    await page.getByRole("button", { name: "Cheapest international" }).click();
    await expect(page.getByTestId("surprise-results")).not.toContainText("Phoenix");
  });

  test("needs only a departure", async ({ page }) => {
    await page.goto("/surprise");
    await page.getByRole("button", { name: /hunt the world/i }).click();
    await expect(page.getByText("Choose where you're flying from")).toBeVisible();
  });
});

test.describe("accounts", () => {
  test("demo sign-in, saved page and sign-out", async ({ page }) => {
    await page.goto("/login?next=/saved");
    await page.getByRole("button", { name: /Ana \(demo\)/ }).click();
    await expect(page).toHaveURL(/\/saved$/);
    await expect(page.getByRole("heading", { name: "Saved", exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Sign out/ }).first().click();
    await expect(page.getByRole("link", { name: /sign in/i }).first()).toBeVisible();
  });

  test("a user without access to a group gets not found", async ({ page }) => {
    await page.goto("/login?next=/groups");
    await page.getByRole("button", { name: /Cleo \(demo\)/ }).click();
    await expect(page).toHaveURL(/\/groups$/);
    await expect(page.getByText("Lisbon crew")).toHaveCount(0);
  });
});

test.describe("security", () => {
  test("sign-in never redirects off the site", async ({ page }) => {
    for (const next of ["//evil.example", "/%5Cevil.example", "https://evil.example"]) {
      await page.goto(`/login?next=${encodeURIComponent(next)}`);
      await page.getByRole("button", { name: /Ben \(demo\)/ }).click();
      await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:3100\//);
      await page.getByRole("button", { name: /Sign out/ }).first().click();
      await expect(page.getByRole("link", { name: /sign in/i }).first()).toBeVisible();
    }
  });

  test("development and admin pages are hidden in production", async ({ request }) => {
    for (const path of ["/dev/checkout-preview", "/dev/discovery-preview", "/admin/usage"]) expect((await request.get(path)).status(), path).toBe(404);
  });

  test("security headers and crawler rules", async ({ request }) => {
    const res = await request.get("/");
    expect(res.headers()["content-security-policy"]).toBeTruthy();
    expect(res.headers()["x-frame-options"] ?? res.headers()["content-security-policy"]).toBeTruthy();
    const robots = await (await request.get("/robots.txt")).text();
    for (const p of ["/search", "/surprise", "/admin/"]) expect(robots).toContain(`Disallow: ${p}`);
  });
});
