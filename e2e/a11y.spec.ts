import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { exactSearch } from "./helpers";

// Automated WCAG 2.x A/AA scan of the core customer pages (demo mode, sample data). Automated checks catch only part of
// accessibility; this guards against regressions in contrast, names, landmarks and ARIA misuse.
const pages: [string, string][] = [
  ["home", "/"],
  ["exact search", exactSearch()],
  ["surprise me", "/surprise"],
  ["weekend hunter", "/weekends"],
  ["privacy", "/privacy"],
  ["login", "/login"],
  ["public deals", "/public-deals"],
  ["saved", "/saved"],
  ["groups", "/groups"],
  ["join group", "/groups/join"],
  ["not found", "/this-page-does-not-exist"],
];

for (const [name, path] of pages) {
  test(`axe: ${name} has no serious or critical violations`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });
}

// Signed-in detail pages need seeded demo data: sign in as the demo user and open the first saved fare / group.
async function scan(page: import("@playwright/test").Page) {
  await page.waitForLoadState("networkidle");
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

test("axe: saved fare detail has no serious or critical violations", async ({ page }) => {
  await page.goto(`/login?next=${encodeURIComponent(exactSearch())}`);
  await page.getByRole("button", { name: /Ana \(demo\)/ }).click();
  const fareForm = page.locator("form").filter({ has: page.getByLabel("Save to") }).first();
  await fareForm.getByRole("button", { name: "Save", exact: true }).click();
  await expect(fareForm.getByRole("status")).toBeVisible(); // wait for the server action before leaving
  await page.goto("/saved");
  const detail = page.locator('a[href^="/deals/"]').first();
  await expect(detail).toBeVisible();
  await detail.click();
  await expect(page).toHaveURL(/\/deals\/[0-9a-f-]+$/);
  expect(await scan(page)).toEqual([]);
});

test("axe: group detail has no serious or critical violations", async ({ page }) => {
  await page.goto("/login?next=/groups");
  await page.getByRole("button", { name: /Ana \(demo\)/ }).click();
  await page.getByRole("link", { name: /Lisbon crew/ }).click();
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]+$/);
  expect(await scan(page)).toEqual([]);
});
