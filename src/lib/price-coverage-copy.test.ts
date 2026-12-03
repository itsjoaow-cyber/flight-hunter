import { describe, expect, it } from "vitest";
import { notificationPriceMessage } from "./price-coverage-copy";

describe("notificationPriceMessage", () => {
  it("does not claim a target hit for legacy unknown coverage", () => {
    const text = notificationPriceMessage({ priceTotal: 99, currency: "USD", priceCoverage: undefined }, { maxPrice: 120, currency: "USD" });
    expect(text).toBe("$99 recorded · price coverage unconfirmed");
    expect(text).not.toContain("under");
  });

  it("labels fare-only target hits with the baggage warning", () => {
    expect(notificationPriceMessage({ priceTotal: 99, currency: "USD", priceCoverage: "fare_only" }, { maxPrice: 120, currency: "USD" }))
      .toBe("$99 fare price · bags may cost extra found, under your $120 target");
  });
});
