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
    await expect(page.getByRole("button", { name: /From: NYC New York — All airports/ })).toBeVisible();
  });

  test("exact search shows labelled sample fares from the metro's real airports", async ({ page }) => {
    await page.goto(exactSearch());
    await expect(page.getByText("Sample data.", { exact: false })).toBeVisible();
    await expect(page.getByTestId("searched-places")).toContainText("JFK, LGA, EWR");
    const cards = page.locator("article");
    await expect(cards.first()).toBeVisible();
    await expect(cards.first()).toContainText(/JFK|LGA|EWR/); // an actual airport, never the metro code
  });

  test("desktop search panel keeps a long metro destination inside the panel", async ({ page }) => {
    // Desktop Chrome is 1280px, so the search form is the 20rem left panel of the Concept C shell (#117).
    await page.goto(exactSearch({ to: "PAR" }));
    await expect(page.getByRole("button", { name: /Destination 1: PAR Paris/ })).toBeVisible();
    const overflowing = await page.evaluate(() => {
      const form = document.querySelector("form")!.getBoundingClientRect();
      return [...document.querySelectorAll("form *")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.right > form.right + 1;
        })
        .map((el) => el.outerHTML.slice(0, 80));
    });
    expect(overflowing).toEqual([]);
  });

  test("find cheaper dates: a batch fills cells and the count moves on", async ({ page }) => {
    await page.goto(exactSearch());
    const grid = page.getByTestId("date-matrix");
    await grid.getByRole("button", { name: "Find cheaper dates" }).click();
    await expect(grid.getByText(/combinations checked/)).toBeVisible();
    const before = await grid.getByText(/combinations checked/).textContent();
    const more = grid.getByRole("button", { name: /Check \d+ more date/ });
    await expect(more).toBeVisible(); // ±3 by default: more cells than one batch
    await more.click();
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
    const results = page.getByTestId("surprise-results");
    await expect(results).toContainText("Phoenix");
    const intl = page.getByRole("button", { name: "Cheapest international" });
    await intl.click();
    await expect(intl).toHaveAttribute("aria-pressed", "true");
    await expect(results).not.toContainText("Phoenix");
    await expect(results).toContainText("Istanbul"); // international results remain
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
    await page.getByRole("button", { name: /Ana \(demo\)/ }).click();
    await page.getByRole("link", { name: /Lisbon crew/ }).click();
    await expect(page).toHaveURL(/\/groups\/[0-9a-f-]+$/);
    const groupUrl = page.url();
    await page.getByRole("button", { name: /Sign out/ }).first().click();
    await expect(page.getByRole("link", { name: /sign in/i }).first()).toBeVisible();
    await page.goto("/login?next=/groups");
    await page.getByRole("button", { name: /Cleo \(demo\)/ }).click();
    await expect(page).toHaveURL(/\/groups$/);
    expect((await page.goto(groupUrl))?.status()).toBe(404);
  });
});

test.describe("security", () => {
  test("sign-in never redirects off the site", async ({ page }) => {
    // encodeURIComponent turns "\" into %5C and tab into %09, which the server decodes back into the raw characters.
    for (const next of ["//evil.example", "/\\evil.example", "/\t/evil.example", "https://evil.example"]) {
      await page.goto(`/login?next=${encodeURIComponent(next)}`);
      await page.getByRole("button", { name: /Ben \(demo\)/ }).click();
      await expect(page).not.toHaveURL(/\/login/); // the redirect has happened…
      await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:3100\/$/); // …to our own home page
      await page.getByRole("button", { name: /Sign out/ }).first().click();
      await expect(page.getByRole("link", { name: /sign in/i }).first()).toBeVisible();
    }
  });

  test("development and admin pages are hidden in production", async ({ request }) => {
    for (const path of ["/dev/checkout-preview", "/dev/discovery-preview", "/dev/fare-row-preview", "/admin/usage"]) expect((await request.get(path)).status(), path).toBe(404);
  });

  test("security headers and crawler rules", async ({ request }) => {
    const res = await request.get("/");
    expect(res.headers()["content-security-policy"]).toBeTruthy();
    expect(res.headers()["x-frame-options"] || /frame-ancestors/.test(res.headers()["content-security-policy"] ?? "")).toBeTruthy();
    const robots = await (await request.get("/robots.txt")).text();
    for (const p of ["/search", "/surprise", "/admin/"]) expect(robots).toContain(`Disallow: ${p}`);
  });
});

test.describe("Weekend Hunter", () => {
  test("lists long weekends without fares, then hunts an exact-date anywhere search", async ({ page }) => {
    await page.goto("/weekends");
    await expect(page.getByRole("heading", { name: "Long weekends" })).toBeVisible();
    await expect(page.getByTestId("weekend-plan").first()).toBeVisible();
    // No airport yet: dates only, nothing to hunt and no prices.
    await expect(page.getByRole("link", { name: /Hunt anywhere/ })).toHaveCount(0);
    await expect(page.getByTestId("weekend-plan").first()).not.toContainText("$");

    await page.goto("/weekends?origin=NYC&adults=2");
    const hunt = page.getByRole("link", { name: /Hunt anywhere/ }).first();
    await expect(hunt).toBeVisible();
    const href = new URL((await hunt.getAttribute("href"))!, "http://x");
    expect(Object.fromEntries(href.searchParams)).toMatchObject({ origin: "NYC", to: "ANY", dateMode: "exact", adults: "2" });
    await hunt.click();
    await expect(page).toHaveURL(/\/search\?/);
    await expect(page.getByRole("heading", { name: "Refine your search" })).toHaveCount(0);
  });
});
