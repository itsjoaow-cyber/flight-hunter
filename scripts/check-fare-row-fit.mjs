// Layout check for the Concept C fare row inside the 516px Figma Deal feed (desktop 2:2).
// The browser suite runs against a production build, where /dev pages return 404, so this runs against `npm run dev`:
//   npm run dev  &&  node scripts/check-fare-row-fit.mjs [baseUrl]
// It asserts that every row in [data-figma-feed] is 516px wide, uses the five-column layout, keeps each column inside
// the row without horizontal overlap or overflow, and shows the full price. Exits non-zero on any failure.
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://localhost:3000";
// PW_CHROMIUM_PATH points at an installed Chromium when the bundled browser for this Playwright version is absent.
const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
await page.goto(`${base}/dev/fare-row-preview`, { waitUntil: "networkidle" });

const report = await page.$$eval("[data-figma-feed] article", (rows) =>
  rows.map((row) => {
    const grid = row.querySelector("[data-fare-row-grid]");
    const g = grid.getBoundingClientRect();
    const cells = [...grid.children].flatMap((c) => (getComputedStyle(c).display === "contents" ? [...c.children] : [c]))
      .filter((c) => getComputedStyle(c).display !== "none");
    const boxes = cells.map((c) => ({ left: c.getBoundingClientRect().left, right: c.getBoundingClientRect().right, overflow: c.scrollWidth - c.clientWidth }));
    const price = row.querySelector("p.font-display");
    const p = price.getBoundingClientRect();
    const problems = [];
    if (Math.round(row.getBoundingClientRect().width) !== 516) problems.push(`row width ${row.getBoundingClientRect().width}`);
    if (cells.length !== 5) problems.push(`expected 5 columns, got ${cells.length}`);
    // One grid row: every column must cross a shared horizontal band.
    const rects = cells.map((c) => c.getBoundingClientRect());
    if (Math.max(...rects.map((r) => r.top)) >= Math.min(...rects.map((r) => r.bottom))) problems.push("columns wrapped onto several rows");
    boxes.forEach((b, i) => {
      if (b.left < g.left - 0.5 || b.right > g.right + 0.5) problems.push(`column ${i + 1} outside the row`);
      if (b.overflow > 1) problems.push(`column ${i + 1} overflows by ${b.overflow}px`);
      if (i > 0 && b.left < boxes[i - 1].right - 0.5) problems.push(`column ${i + 1} overlaps column ${i}`);
    });
    if (p.right > g.right + 0.5 || price.scrollWidth > price.clientWidth + 1) problems.push(`price "${price.textContent}" clipped`);
    return { label: row.closest("li")?.getAttribute("aria-label"), columns: boxes.map((b) => Math.round(b.right - b.left)), price: price.textContent, problems };
  }),
);
await browser.close();

if (report.length === 0) {
  console.error("No rows found in [data-figma-feed].");
  process.exit(1);
}
let failed = false;
for (const r of report) {
  console.log(`${r.problems.length ? "FAIL" : "ok  "} ${r.label}: columns ${r.columns.join("/")}px, price ${r.price}${r.problems.length ? ` (${r.problems.join("; ")})` : ""}`);
  failed ||= r.problems.length > 0;
}
process.exit(failed ? 1 : 0);
