import { describe, expect, it } from "vitest";
import { handoffFor, matchesSellerConfirmation, tripSummary } from "./airlines";

describe("handoffFor", () => {
  it("keeps historical airline observations separate from current verification", () => {
    expect(handoffFor("American").kind).toBe("cart");
    expect(handoffFor("COPA")).toMatchObject({ kind: "search", blocksEmbedded: true });
    expect(handoffFor("Copa Airlines").kind).toBe("search");
    expect(handoffFor("American (Brazil market)").kind).toBe("unverified"); // only the US market was tested
    expect(handoffFor("JetBlue")).toEqual({ kind: "unverified" });
  });

});

describe("tripSummary", () => {
  it("lists seller, every flight, party and quoted total", () => {
    const text = tripSummary(
      { adults: 2, currency: "USD", segments: [{ flight: "CM 813", airline: "Copa", from: "JFK", to: "PTY", depart: "2027-03-05 06:46", arrive: "12:20" }] },
      { seller: "COPA", fareBrand: "Economy Basic", price: 760 },
    );
    expect(text).toBe("COPA · Economy Basic\nCM 813  JFK 2027-03-05 06:46 → PTY 12:20\n2 adults · quoted total 760 USD, before bags (confirm the final price with the airline)");
  });
});


describe("matchesSellerConfirmation", () => {
  const expected = {
    seller: "American", segments: ["AA 1@JFK 08:00-LAX 11:00"], adults: 2, cabin: "economy",
    currency: "USD", fareBrand: "Main Cabin", price: 900,
    baggage: ["1 carry-on", "1st checked bag: 40"], terms: ["No refunds", "Changes for a fee"],
  };
  const receipt = {
    ...expected, confirmedAt: "2026-12-02T13:00:00.000Z", handoff: "seller-token",
    baggage: [...expected.baggage].reverse(), terms: [" changes for A fee ", "NO REFUNDS"],
  };

  it("accepts an exact current receipt while normalizing policy presentation", () => {
    expect(matchesSellerConfirmation(expected, receipt, Date.parse("2026-12-02T13:01:00.000Z"))).toBe(true);
  });

  it.each([
    { segments: ["AA 2@JFK 08:00-LAX 11:00"] },
    { adults: 1 }, { cabin: "business" }, { currency: "BRL" }, { fareBrand: "Basic" },
    { price: 901 }, { baggage: ["1 carry-on"] }, { terms: ["Refundable"] }, { handoff: "" },
  ])("rejects mismatched current evidence %j", (change) => {
    expect(matchesSellerConfirmation(expected, { ...receipt, ...change }, Date.parse("2026-12-02T13:01:00.000Z"))).toBe(false);
  });

  it("rejects stale, future or incomplete evidence", () => {
    const now = Date.parse("2026-12-02T13:03:00.001Z");
    expect(matchesSellerConfirmation(expected, receipt, now)).toBe(false);
    expect(matchesSellerConfirmation(expected, { ...receipt, confirmedAt: "2026-12-02T13:04:00.001Z" }, now)).toBe(false);
    expect(matchesSellerConfirmation({ ...expected, terms: [] }, receipt, Date.parse("2026-12-02T13:01:00.000Z"))).toBe(false);
  });
});
