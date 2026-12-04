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
