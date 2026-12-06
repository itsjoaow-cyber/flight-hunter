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

test("floating tab bar is inset, marks the active route and has 44px targets", async ({ page }) => {
  await page.goto("/public-deals");
  const nav = page.getByRole("navigation", { name: "Sections" });
  await expect(nav.getByRole("link", { name: /Deals/ })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: /Flights/ })).not.toHaveAttribute("aria-current", "page");
  const width = page.viewportSize()!.width;
  const links = nav.getByRole("link");
  expect(await links.count()).toBe(5);
  for (let i = 0; i < 5; i++) {
    const box = (await links.nth(i).boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(8);
    expect(box.x + box.width).toBeLessThanOrEqual(width - 8);
  }
  // Labels must be the short phone labels and must not be clipped (320px is the tightest case).
  await expect(links.nth(3)).toHaveText("Groups");
  for (let i = 0; i < 5; i++) {
    const clipped = await links.nth(i).locator("span").first().evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(clipped).toBe(false);
  }
  // Concept C: the active tab is a filled accent pill with on-accent text; inactive tabs are not filled.
  const colors = await nav.getByRole("link", { name: /Deals/ }).evaluate((el) => {
    const resolve = (token: string, prop: "backgroundColor" | "color") => {
      const probe = document.createElement("span");
      probe.style[prop] = `var(${token})`;
      document.body.appendChild(probe);
      const value = getComputedStyle(probe)[prop];
      probe.remove();
      return value;
    };
    const cs = getComputedStyle(el);
    return { bg: cs.backgroundColor, fg: cs.color, accent: resolve("--accent", "backgroundColor"), onAccent: resolve("--on-accent", "color") };
  });
  expect(colors.bg).toBe(colors.accent);
  expect(colors.fg).toBe(colors.onAccent);
  const inactiveBg = await links.nth(0).evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(inactiveBg).not.toBe(colors.accent);
});

test("home search option chips, flex select, banner link and footer link have 44px touch targets", async ({ page }) => {
  await page.goto("/");
  const targets = [
    page.getByRole("button", { name: "Anywhere" }),
    page.locator("label", { hasText: "Direct only" }),
    page.locator('select[name="flex"], select:has(option[value="1"])').first(),
    page.getByRole("link", { name: "Privacy & security" }),
  ];
  for (const t of targets) {
    const box = await t.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(43.5);
  }
  // Setup is an inline link with an invisible hit area: probe below its centre and above it as far as the viewport top allows (the banner is the first row on the page).
  const setup = page.getByRole("link", { name: "Setup" });
  const rect = (await setup.boundingBox())!;
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  for (const y of [Math.max(cy - 21, 1), cy + 21]) {
    const hitsSetup = await page.evaluate(([x, yy]) => document.elementFromPoint(x, yy)?.closest("a")?.textContent?.trim() === "Setup", [cx, y]);
    expect(hitsSetup).toBe(true);
  }
  for (const x of [rect.x - 5.5, rect.x + rect.width + 5.5]) {
    const hitsSetup = await page.evaluate(([xx, y]) => document.elementFromPoint(xx, y)?.closest("a")?.textContent?.trim() === "Setup", [x, cy]);
    expect(hitsSetup).toBe(true);
  }
  await noHorizontalOverflow(page);
});
