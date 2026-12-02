import { describe, expect, it } from "vitest";
import type { Deal } from "@/lib/types";
import { compareSplit, oneWayInputs } from "./split-tickets";

const deal = (price: number, extra: Partial<Deal> = {}) =>
  ({ id: String(price), provider: "serpapi", dataKind: "live", origin: "JFK", destination: "AUA", departDate: "2027-03-05", priceTotal: price, currency: "USD", adults: 2, cabin: "economy", carrier: "JetBlue", flightNumbers: ["B6 1"], stops: 1, ...extra }) as Deal;
const rt = deal(700, { returnDate: "2027-03-08", returnOrigin: "AUA", returnDestination: "EWR" });

describe("oneWayInputs", () => {
  it("rebuilds both legs on the same airports, dates, party and cabin", () => {
    const [out, back] = oneWayInputs(rt)!;
    expect([out.origin, out.destinations, out.departDate, out.oneWay, out.adults]).toEqual(["JFK", ["AUA"], "2027-03-05", true, 2]);
    expect([back.origin, back.destinations, back.departDate]).toEqual(["AUA", ["EWR"], "2027-03-08"]);
    expect(oneWayInputs(deal(1))).toBeNull();
  });
});

describe("compareSplit", () => {
  it("adds the cheapest comparable one-way per leg and reports the difference and mixed airlines", () => {
    const r = compareSplit(rt, [deal(300), deal(250, { carrier: "Spirit" }), deal(100, { currency: "EUR" }), deal(90, { dataKind: "sample" })], [deal(320, { departDate: "2027-03-08" })]);
    expect([r.total, r.difference, r.mixedAirlines, r.out?.price, r.back?.price]).toEqual([570, 130, true, 250, 320]);
  });

  it("explains a missing leg instead of comparing", () => {
    expect(compareSplit(rt, [deal(300)], []).why).toBe("No one-way fare was found for the return");
    expect(compareSplit(rt, [deal(300, { adults: 1 })], [deal(300)]).why).toBe("No one-way fare was found for the outbound");
  });

  it("prefers the card's own outbound flights and never a leg with more stops", () => {
    const r = compareSplit({ ...rt, stops: 0 }, [deal(200, { flightNumbers: ["NK 9"], stops: 0 }), deal(260, { stops: 0 }), deal(150, { stops: 1 })], [deal(300, { stops: 0 }), deal(100, { stops: 2 })]);
    expect([r.out?.price, r.sameOutbound, r.back?.price]).toEqual([260, true, 300]);
  });
});
