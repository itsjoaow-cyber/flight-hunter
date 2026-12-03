import { describe, expect, it } from "vitest";
import type { Deal } from "@/lib/types";
import { connectionProtectionLabel, groupComparable, hasCurrentQuote, hasPriceEvidence, hasProtectedConnectionEvidence } from "./compare";

const mk = (id: string, price: number, extra: Partial<Deal> = {}) => ({
  deal: {
    id, provider: "t", providerName: "T", dataKind: "live", priceEvidence: "current_quote", priceCoverage: "fare_only", origin: "JFK", destination: "AUA", departDate: "2027-03-05", returnDate: "2027-03-08",
    priceTotal: price, priceIsEstimate: false, currency: "USD", adults: 2, cabin: "economy", stops: 0, fetchedAt: "2026-12-01T00:00:00Z",
    bookingUrl: "", bookingLabel: "x", ...extra,
  } as Deal,
  token: `tok-${id}`,
});

const byPrice = (a: Deal, b: Deal) => a.priceTotal - b.priceTotal;

describe("groupComparable", () => {
  it("ranks prices only within the same data kind and currency, live first", () => {
    const groups = groupComparable(
      [
        mk("sample", 10, { dataKind: "sample" }),
        mk("eur", 500, { currency: "EUR" }),
        mk("live-hi", 1010.88),
        mk("cached", 400, { dataKind: "cached", priceIsEstimate: true }),
        mk("sandbox", 300, { dataKind: "test" }),
        mk("live-lo", 900),
      ],
      byPrice,
    );
    expect(groups.map((g) => g.key)).toEqual(["live|EUR|fare_only", "live|USD|fare_only", "cached|USD|fare_only", "test|USD|fare_only", "sample|USD|fare_only"]);
    expect(groups[1].items.map((i) => i.deal.id)).toEqual(["live-lo", "live-hi"]);
    // The cheaper sandbox and sample fares never rank above a live offer.
    expect(groups.flatMap((g) => g.items.map((i) => i.deal.id)).indexOf("sandbox")).toBeGreaterThan(2);
  });

  it("separates all-in, fare-only and unknown amounts before ranking", () => {
    const groups = groupComparable(
      [
        mk("unknown", 50, { priceCoverage: undefined }),
        mk("fare", 100, { priceCoverage: "fare_only" }),
        mk("all-in", 300, { priceCoverage: "all_in" }),
      ],
      byPrice,
    );
    expect(groups.map((g) => [g.priceCoverage, g.items[0].deal.id])).toEqual([
      ["all_in", "all-in"],
      ["fare_only", "fare"],
      ["unknown", "unknown"],
    ]);
  });

  it("does not let an unverified lead suppress trusted-provider fallback", () => {
    expect(hasCurrentQuote([mk("lead", 100, { priceEvidence: "unverified" }).deal])).toBe(false);
    expect(hasCurrentQuote([mk("lead", 100, { priceEvidence: "unverified" }).deal, mk("quote", 500).deal])).toBe(true);
  });

  it("preserves the selected price sort without treating an unverified lead as trusted", () => {
    const groups = groupComparable([mk("lead", 100, { priceEvidence: "unverified" }), mk("quote", 500)], byPrice);
    expect(groups[0].items.map((i) => i.deal.id)).toEqual(["lead", "quote"]);
    expect(hasPriceEvidence(groups[0].items[0].deal)).toBe(false);
    expect(hasPriceEvidence(groups[0].items[1].deal)).toBe(true);
  });

  it("preserves price order while exposing protection evidence for trusted highlights", () => {
    const groups = groupComparable(
      [
        mk("self", 100, { stops: 1, connectionProtection: "self_transfer" }),
        mk("unknown", 200, { stops: 1, connectionProtection: "unknown" }),
        mk("protected", 500, { stops: 1, connectionProtection: "protected" }),
      ],
      byPrice,
    );
    expect(groups[0].items.map((i) => i.deal.id)).toEqual(["self", "unknown", "protected"]);
    expect(hasProtectedConnectionEvidence(groups[0].items[0].deal)).toBe(false);
    expect(hasProtectedConnectionEvidence(groups[0].items[2].deal)).toBe(true);
    expect(connectionProtectionLabel(groups[0].items[0].deal)).toBe("Self-transfer · separate tickets");
  });

  it("treats missing protection evidence as unknown and nonstop as not applicable", () => {
    expect(connectionProtectionLabel(mk("unknown", 200, { stops: 1 }).deal)).toBe("Connection protection unknown");
    expect(hasProtectedConnectionEvidence(mk("nonstop", 200).deal)).toBe(true);
    expect(connectionProtectionLabel(mk("nonstop", 200).deal)).toBeNull();
  });

  it("keeps every item it is given, so upstream filters decide what is shown", () => {
    const items = [mk("a", 3), mk("b", 1, { stops: 1 }), mk("c", 2, { dataKind: "cached" })];
    const groups = groupComparable(items, byPrice);
    expect(groups.flatMap((g) => g.items).length).toBe(3);
    expect(groups[0].items.map((i) => i.token)).toEqual(["tok-b", "tok-a"]);
  });
});
