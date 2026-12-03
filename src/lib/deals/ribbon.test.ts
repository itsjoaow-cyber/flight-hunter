import { describe, expect, it } from "vitest";
import type { Deal } from "@/lib/types";
import { groupComparable } from "./compare";
import { priceRibbonFor } from "./ribbon";

const deal = (id: string, priceTotal: number, extra: Partial<Deal> = {}): Deal => ({
  id,
  provider: "fixture",
  providerName: "Fixture",
  dataKind: "live",
  priceEvidence: "current_quote",
  origin: "JFK",
  destination: "AUA",
  departDate: "2027-03-05",
  returnDate: "2027-03-08",
  priceTotal,
  priceIsEstimate: false,
  currency: "USD",
  adults: 2,
  cabin: "economy",
  stops: 1,
  connectionProtection: "protected",
  fetchedAt: "2026-12-03T00:00:00Z",
  bookingUrl: "",
  bookingLabel: "fixture",
  ...extra,
});

describe("priceRibbonFor", () => {
  it("labels an evidenced cheapest protected fare", () => {
    const d = deal("protected", 300);
    expect(priceRibbonFor(d, {
      sortByPrice: true,
      groupIndex: 0,
      itemIndex: 0,
      groupSize: 2,
      shownCount: 2,
      totalCount: 2,
    })).toBe("Lowest price found");
  });

  it("does not label unknown or self-transfer connections as a trusted lowest price", () => {
    for (const connectionProtection of ["unknown", "self_transfer"] as const) {
      expect(priceRibbonFor(deal(connectionProtection, 100, { connectionProtection }), {
        sortByPrice: true,
        groupIndex: 0,
        itemIndex: 0,
        groupSize: 2,
        shownCount: 2,
        totalCount: 2,
      })).toBeUndefined();
    }
  });

  it("keeps numerical price order and never moves the ribbon to a pricier protected fare", () => {
    const items = [
      { deal: deal("unknown", 100, { connectionProtection: "unknown" }) },
      { deal: deal("protected", 500) },
    ];
    const group = groupComparable(items, (a, b) => a.priceTotal - b.priceTotal)[0];
    expect(group.items.map((item) => item.deal.id)).toEqual(["unknown", "protected"]);
    expect(group.items.map((item, itemIndex) => priceRibbonFor(item.deal, {
      sortByPrice: true,
      groupIndex: 0,
      itemIndex,
      groupSize: group.items.length,
      shownCount: group.items.length,
      totalCount: group.items.length,
    }))).toEqual([undefined, undefined]);
  });

  it("uses the filtered-results wording only for an eligible fare", () => {
    expect(priceRibbonFor(deal("protected", 300), {
      sortByPrice: true,
      groupIndex: 0,
      itemIndex: 0,
      groupSize: 2,
      shownCount: 2,
      totalCount: 3,
    })).toBe("Lowest of these results");
  });
});
