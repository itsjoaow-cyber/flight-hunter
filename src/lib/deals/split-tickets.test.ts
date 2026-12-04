import { describe, expect, it } from "vitest";
import type { Deal } from "@/lib/types";
import { compareSplit, oneWayInputs } from "./split-tickets";

const deal = (price: number, extra: Partial<Deal> = {}) =>
  ({
    id: String(price), provider: "serpapi", providerName: "Google Flights", dataKind: "live",
    priceEvidence: "current_quote", priceCoverage: "fare_only", connectionProtection: "unknown",
    origin: "JFK", destination: "AUA", departDate: "2027-03-05", priceTotal: price,
    priceIsEstimate: false, currency: "USD", adults: 2, cabin: "economy", carrier: "JetBlue",
    flightNumbers: ["B6 1"], stops: 1, fetchedAt: "2027-01-01T00:00:00Z",
    bookingUrl: "https://example.com", bookingLabel: "Check", ...extra,
  }) as Deal;
const back = (price: number, extra: Partial<Deal> = {}) =>
  deal(price, { origin: "AUA", destination: "EWR", departDate: "2027-03-08", flightNumbers: ["B6 2"], ...extra });
const rt = deal(700, { returnDate: "2027-03-08", returnOrigin: "AUA", returnDestination: "EWR" });

describe("oneWayInputs", () => {
  it("rebuilds both legs on the same airports, dates, party and cabin", () => {
    const [out, inbound] = oneWayInputs(rt)!;
    expect([out.origin, out.destinations, out.departDate, out.oneWay, out.adults]).toEqual(["JFK", ["AUA"], "2027-03-05", true, 2]);
    expect([inbound.origin, inbound.destinations, inbound.departDate]).toEqual(["AUA", ["EWR"], "2027-03-08"]);
    expect(oneWayInputs(deal(1))).toBeNull();
  });
});

describe("compareSplit", () => {
  it("adds the cheapest comparable one-way per leg and reports the difference and mixed airlines", () => {
    const r = compareSplit(
      rt,
      [deal(300), deal(250, { carrier: "Spirit" }), deal(100, { currency: "EUR" }), deal(90, { dataKind: "sample" })],
      [back(320)],
    );
    expect([r.total, r.difference, r.mixedAirlines, r.out?.price, r.back?.price, r.priceCoverage]).toEqual([570, 130, true, 250, 320, "fare_only"]);
  });

  it("explains a missing comparable leg instead of comparing", () => {
    expect(compareSplit(rt, [deal(300)], []).why).toBe("No comparable one-way fare was found for the return");
    expect(compareSplit(rt, [deal(300, { adults: 1 })], [back(300)]).why).toBe("No comparable one-way fare was found for the outbound");
    expect(compareSplit(rt, [deal(300, { origin: "LGA" })], [back(300)]).total).toBeUndefined();
    expect(compareSplit({ ...rt, market: "gb" }, [deal(300, { market: "us" })], [back(300, { market: "gb" })]).total).toBeUndefined();
  });

  it("prefers the card's own outbound flights and never a leg with more stops", () => {
    const directRt = { ...rt, stops: 0 };
    const r = compareSplit(
      directRt,
      [deal(200, { flightNumbers: ["NK 9"], stops: 0 }), deal(260, { stops: 0 }), deal(150, { stops: 1 })],
      [back(300, { stops: 0 }), back(100, { stops: 2 })],
    );
    expect([r.out?.price, r.sameOutbound, r.back?.price]).toEqual([260, true, 300]);
  });

  it("never compares fare-only, all-in, or unknown price scopes", () => {
    expect(compareSplit(rt, [deal(250, { priceCoverage: "all_in" })], [back(300)]).total).toBeUndefined();
    expect(compareSplit(rt, [deal(250)], [back(300, { priceCoverage: "unknown" })]).total).toBeUndefined();
    const unknown = compareSplit({ ...rt, priceCoverage: "unknown" }, [deal(250)], [back(300)]);
    expect(unknown.total).toBeUndefined();
    expect(unknown.why).toBe("This round-trip price coverage is unknown");
  });

  it("requires current quotes even when dataKind says live", () => {
    expect(compareSplit(rt, [deal(250, { priceEvidence: "unverified" })], [back(300)]).total).toBeUndefined();
    const observed = compareSplit({ ...rt, priceEvidence: "observed_price" }, [deal(250)], [back(300)]);
    expect(observed.total).toBeUndefined();
    expect(observed.why).toBe("This round-trip price is not a current quote");
  });

  it("keeps protected, self-transfer, unknown, and nonstop risk scopes separate", () => {
    const protectedRt = { ...rt, connectionProtection: "protected" as const };
    expect(compareSplit(protectedRt, [deal(250)], [back(300)]).total).toBeUndefined();
    expect(compareSplit(protectedRt, [deal(250, { connectionProtection: "self_transfer" })], [back(300, { connectionProtection: "protected" })]).total).toBeUndefined();
    expect(compareSplit(
      protectedRt,
      [deal(250, { connectionProtection: "protected" })],
      [back(300, { connectionProtection: "protected" })],
    ).total).toBe(550);
    expect(compareSplit(
      { ...rt, stops: 0 },
      [deal(250, { stops: 1 })],
      [back(300, { stops: 0 })],
    ).total).toBeUndefined();
  });
});
