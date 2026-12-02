import { describe, expect, it } from "vitest";
import type { BookingCheck, BookingOption } from "@/lib/providers/serpapi";
import type { Deal } from "@/lib/types";
import { compareBookingChecks, pairMarkets } from "./market-compare";

const deal = (market: "us" | "br", price: number, extra: Partial<Deal> = {}) =>
  ({
    id: `${market}-${price}`, provider: "serpapi", providerName: "G", dataKind: "live", origin: "JFK", destination: "AUA", departDate: "2027-03-05",
    returnDate: "2027-03-08", priceTotal: price, priceIsEstimate: true, currency: "USD", market, adults: 2, cabin: "economy", stops: 1,
    flightNumbers: ["AA 1444", "AA 616"], fetchedAt: "", bookingUrl: "", bookingLabel: "", ...extra,
  }) as Deal;

describe("pairMarkets", () => {
  it("pairs only identical outbound flights, party, cabin and currency", () => {
    const us = [deal("us", 638), deal("us", 909, { flightNumbers: ["UA 1042"] }), deal("us", 700, { flightNumbers: undefined })];
    const br = [deal("br", 610), deal("br", 900, { flightNumbers: ["UA 1042"], adults: 1 }), deal("br", 650, { flightNumbers: ["CM 865"] })];
    const { twins, onlyOther, onlyPrimary } = pairMarkets(us, br);
    expect([...twins].map(([a, b]) => [a.priceTotal, b.priceTotal])).toEqual([[638, 610]]);
    expect(onlyOther.map((d) => d.priceTotal)).toEqual([900, 650]); // party size differs → not a twin
    expect(onlyPrimary.map((d) => d.priceTotal)).toEqual([909, 700]); // no flight numbers → never paired
  });
});

const opt = (price: number, extra: Partial<BookingOption> = {}): BookingOption => ({
  seller: "American", airline: true, fareBrand: "Main Cabin", price, baggage: ["1 free carry-on", "1st checked bag: 100"], terms: ["No refunds"], handoffToken: "u", ...extra,
});
const check = (options: BookingOption[], extra: Partial<BookingCheck> = {}): BookingCheck => ({
  checkedAt: "", expiresAt: "", currency: "USD", market: "us", adults: 2, searchedPrice: 0, notes: [], options,
  segments: [{ flight: "AA 1444", airline: "American", from: "JFK", to: "CLT", depart: "2027-03-05 07:46", arrive: "09:55" }], ...extra,
});

describe("compareBookingChecks", () => {
  it("names the cheaper market only for the same seller, fare brand, baggage and terms", () => {
    const r = compareBookingChecks(
      check([opt(827), opt(627, { fareBrand: "Basic Economy", baggage: ["1st checked bag: 110"] }), opt(1663, { fareBrand: "Main Plus" })]),
      check([opt(790), opt(600, { fareBrand: "Basic Economy", baggage: ["1st checked bag: 120"] }), opt(500, { seller: "Expedia", airline: false })], { market: "br" }),
    );
    if (!r.ok) throw new Error(r.why);
    const by = Object.fromEntries(r.rows.map((x) => [x.fareBrand, x]));
    expect(by["Main Cabin"]).toMatchObject({ comparable: true, cheaper: "b" });
    expect(by["Basic Economy"]).toMatchObject({ comparable: false, why: "Baggage or fare terms differ between markets" });
    expect(by["Main Plus"]).toMatchObject({ comparable: false, why: "Only offered online in one market" });
    expect(r.rows.some((x) => x.seller === "Expedia")).toBe(false); // agencies never compared
  });

  it("refuses to compare different flights, party sizes or currencies, or missing terms", () => {
    const other = check([opt(1)], { segments: [{ flight: "AA 999", airline: "American", from: "JFK", to: "CLT", depart: "2027-03-05 07:46", arrive: "09:55" }] });
    expect(compareBookingChecks(check([opt(2)]), other)).toEqual({ ok: false, why: "The two markets returned different flights" });
    expect(compareBookingChecks(check([opt(2)]), check([opt(1)], { adults: 1 })).ok).toBe(false);
    expect(compareBookingChecks(check([opt(2)]), check([opt(1)], { currency: "BRL" })).ok).toBe(false);
    const r = compareBookingChecks(check([opt(2)]), check([opt(1, { terms: [] })]));
    expect(r.ok && r.rows[0]).toMatchObject({ comparable: false, why: "Baggage or fare terms not reported in both markets" });
  });

  it.each([
    { fareBrand: undefined },
    { fareBrand: "   " },
    { baggage: ["  "] },
    { terms: ["\t"] },
  ])("keeps prices visible without claiming savings for incomplete evidence %j", (missing) => {
    const result = compareBookingChecks(check([opt(100, missing)]), check([opt(90, missing)]));
    if (!result.ok) throw new Error(result.why);
    expect(result.rows[0]).toMatchObject({ comparable: false, a: { price: 100 }, b: { price: 90 } });
    expect(result.rows[0].cheaper).toBeUndefined();
    expect(result.rows[0].why).toBeTruthy();
  });

  it("compares equivalent policy lines regardless of order, case or whitespace", () => {
    const result = compareBookingChecks(check([opt(100)]), check([opt(90, {
      baggage: [" 1ST CHECKED BAG: 100 ", "", "1 FREE   CARRY-ON"], terms: ["NO REFUNDS"],
    })]));
    expect(result.ok && result.rows[0]).toMatchObject({ comparable: true, cheaper: "b" });
  });

  it("preserves policy line boundaries and seller and fare brand boundaries", () => {
    const left = check([opt(100, { baggage: ["a|b"] }), opt(80, { seller: "X|Y", fareBrand: "Z" })]);
    const right = check([opt(90, { baggage: ["a", "b"] }), opt(70, { seller: "X", fareBrand: "Y|Z" })]);
    const result = compareBookingChecks(left, right);
    if (!result.ok) throw new Error(result.why);
    expect(result.rows).toHaveLength(3);
    expect(result.rows.every(row => !row.comparable && !row.cheaper)).toBe(true);
  });
});
