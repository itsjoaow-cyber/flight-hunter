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

test("persistent fare summary follows the active card, keeps its label and one tap reaches only that card's check", async ({ page }) => {
  await page.goto(exactSearch());
  const bar = page.getByTestId("fare-summary-bar");
  const cards = page.locator("[data-fare-id]");
  // The bar only mounts once the page has hydrated: wait for it before touching card DOM.
  // Re-scroll until it appears: a scroll that lands before hydration (or before layout settles) is not observed.
  await expect(async () => {
    await cards.nth(0).evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - window.innerHeight * 0.4));
    await expect(bar).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  // Demo mode has no live provider, so give two cards a synthetic check control that records its own presses.
  await page.evaluate(() => {
    (window as unknown as { presses: Record<string, number> }).presses = {};
    document.querySelectorAll<HTMLElement>("[data-fare-id]").forEach((card, i) => {
      if (i !== 2 && i !== 4) return;
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("data-fare-cta", "");
      b.textContent = "synthetic check";
      b.onclick = () => ((window as unknown as { presses: Record<string, number> }).presses[card.dataset.fareId!] = ((window as unknown as { presses: Record<string, number> }).presses[card.dataset.fareId!] ?? 0) + 1);
      card.querySelector("article")!.appendChild(b);
    });
  });
  const pressesOf = () => page.evaluate(() => (window as unknown as { presses: Record<string, number> }).presses);
  const identity = async (index: number) => {
    const card = cards.nth(index);
    return {
      id: (await card.getAttribute("data-fare-id"))!,
      route: ((await card.locator("h3").innerText()).match(/^([A-Z]{3}) to ([A-Z]{3})/)!).slice(1, 3).join(" → "),
      carrier: await card.locator("article > div").first().locator("span.truncate").innerText(),
      price: (await card.locator("p.font-display").innerText()).trim(),
      badge: await card.locator("article span").filter({ hasText: /^Sample data, not a real fare$/ }).first().innerText(),
    };
  };
  const centre = async (index: number) => {
    const card = cards.nth(index);
    await card.evaluate((el) => {
      const r = el.getBoundingClientRect();
      window.scrollBy(0, r.top + r.height / 2 - window.innerHeight * 0.4);
    });
  };
  for (const index of [2, 4]) {
    const want = await identity(index);
    await centre(index);
    await expect(bar.getByText(want.route)).toBeVisible();
    const text = (await bar.innerText()).replace(/\s+/g, " ");
    // Complete amount (cents kept when present), the card's own route and carrier, and its provenance label.
    expect(text).toContain(want.price.replace(/\s+/g, " "));
    expect(text).toContain(want.carrier);
    await expect(bar.getByTestId("fare-summary-kind")).toHaveText(want.badge);
    // Actionable fare: the label stays beside the button, and one tap reaches only this card's control.
    const before = await pressesOf();
    await bar.getByRole("button", { name: /^Check (airline booking|current price)/ }).click();
    const after = await pressesOf();
    expect(after[want.id]).toBe((before[want.id] ?? 0) + 1);
    expect(Object.keys(after).filter((k) => k !== want.id).every((k) => after[k] === before[k])).toBe(true);
  }
  // A card without a control has no button but still shows its label.
  await centre(0);
  await expect(bar.getByRole("button", { name: /^Check (airline booking|current price)/ })).toHaveCount(0);
  await expect(bar.getByTestId("fare-summary-kind")).toBeVisible();
  const barBox = (await bar.locator("> div").boundingBox())!;
  const tabBox = (await page.getByRole("navigation", { name: "Sections" }).locator("ul").boundingBox())!;
  expect(barBox.y + barBox.height).toBeLessThanOrEqual(tabBox.y);
  expect(barBox.x).toBeGreaterThanOrEqual(8);
  expect(barBox.x + barBox.width).toBeLessThanOrEqual(page.viewportSize()!.width - 8);
  await noHorizontalOverflow(page);
});

test("on a phone the airport comparison (and calendar) follow the fares, and keyboard focus follows the same order", async ({ page }) => {
  await page.goto(exactSearch({ to: "LIS" }));
  const firstFare = page.locator("[data-fare-id]").first();
  const compare = page.getByTestId("airport-compare");
  const pageY = (loc: import("@playwright/test").Locator) => loc.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  // The block moves after hydration: wait until it is below the first fare.
  await expect(async () => expect(await pageY(compare)).toBeGreaterThan(await pageY(firstFare))).toPass({ timeout: 15_000 });
  await expect(compare).toHaveCount(1);

  // Start at Sort and Tab onward: each focus target must sit at or below the previous one, so focus never jumps down the page
  // to the comparison and back up to the filters.
  await page.getByLabel("Sort").focus();
  let last = -1;
  let reachedCompare = false;
  const seen: string[] = [];
  for (let i = 0; i < 40 && !reachedCompare; i++) {
    const t = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const r = el.getBoundingClientRect();
      return { y: r.top + window.scrollY, inCompare: !!el.closest('[data-testid="airport-compare"]'), label: (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 30) };
    });
    seen.push(`${t.label}@${Math.round(t.y)}`);
    expect(t.y, `focus went back up at ${seen.join(" > ")}`).toBeGreaterThanOrEqual(last - 2);
    last = t.y;
    reachedCompare = t.inCompare;
    await page.keyboard.press("Tab");
  }
  expect(reachedCompare, `airport comparison never reached: ${seen.join(" > ")}`).toBe(true);
  expect(last).toBeGreaterThan(await pageY(firstFare));
});
