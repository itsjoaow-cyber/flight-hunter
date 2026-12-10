import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "phone-320", width: 320, height: 700 },
  { name: "phone-375", width: 375, height: 812 },
  { name: "phone-390", width: 390, height: 844 },
  { name: "phone-430", width: 430, height: 932 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1024", width: 1024, height: 768 },
  { name: "desktop-1280", width: 1280, height: 800 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "desktop-1920", width: 1920, height: 1080 },
] as const;

const expectInsideViewport = async (locator: import("@playwright/test").Locator, width: number) => {
  const box = await locator.boundingBox();
  expect(box, "control must have a rendered box").not.toBeNull();
  expect(box!.x, "control must not be clipped on the left").toBeGreaterThanOrEqual(-1);
  expect(box!.x + box!.width, "control must not be clipped on the right").toBeLessThanOrEqual(width + 1);
};

for (const viewport of VIEWPORTS) {
  test(`Concept C shell remains usable at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/");

    const from = page.getByRole("combobox", { name: "From" });
    const submit = page.getByRole("button", { name: "Search flights", exact: true });
    await expect(from).toBeVisible();
    await expect(submit).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "document must not scroll horizontally").toBeLessThanOrEqual(1);
    await expectInsideViewport(from, viewport.width);
    await expectInsideViewport(submit, viewport.width);

    if (viewport.width <= 430) {
      for (const control of [from, submit]) {
        const box = await control.boundingBox();
        expect(box!.height, "primary phone controls need a 44px touch target").toBeGreaterThanOrEqual(44);
      }
      const mobileNav = page.getByRole("navigation", { name: "Sections" });
      await expect(mobileNav).toBeVisible();
      for (const link of await mobileNav.getByRole("link").all()) {
        const box = await link.boundingBox();
        expect(box, "mobile navigation links must render").not.toBeNull();
        expect(box!.width, "mobile navigation links need a 44px-wide touch target").toBeGreaterThanOrEqual(44);
        expect(box!.height, "mobile navigation links need a 44px-tall touch target").toBeGreaterThanOrEqual(44);
        await expectInsideViewport(link, viewport.width);
      }
    }

    await testInfo.attach(`concept-c-${viewport.name}`, {
      body: await page.screenshot({ fullPage: true, animations: "disabled" }),
      contentType: "image/png",
    });
  });
}
