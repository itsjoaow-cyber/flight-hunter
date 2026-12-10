import { afterEach, describe, expect, it, vi } from "vitest";
import type { Deal } from "@/lib/types";
import { featuredQuery, featuredTrip, lowestByDay } from "./featured";

const deal = (departDate: string, priceTotal: number): Deal =>
  ({ id: `${departDate}-${priceTotal}`, departDate, priceTotal, dataKind: "sample" }) as Deal;

describe("desktop home featured trip", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("keeps the lowest fare per departure day and never fills days without a fare", () => {
    const days = lowestByDay([deal("2027-01-02", 500), deal("2027-01-02", 420), deal("2027-01-04", 610)], "2027-01-01", "2027-01-05");
    expect(days).toEqual([
      { date: "2027-01-01", price: undefined },
      { date: "2027-01-02", price: 420 },
      { date: "2027-01-03", price: undefined },
      { date: "2027-01-04", price: 610 },
      { date: "2027-01-05", price: undefined },
    ]);
  });

  it("links to a real flexible search for the featured route", () => {
    const q = featuredQuery(new Date("2027-01-01T12:00:00Z"));
    expect(Object.fromEntries(q)).toMatchObject({ origin: "NYC", to: "LIS", dateMode: "flexible", from: "2027-01-31", until: "2027-03-02", adults: "2" });
  });

  it("in demo mode shows only labelled sample fares", async () => {
    for (const k of ["SERPAPI_API_KEY", "DUFFEL_ACCESS_TOKEN", "TRAVELPAYOUTS_TOKEN"]) vi.stubEnv(k, "");
    const trip = await featuredTrip(new Date("2027-01-01T12:00:00Z"));
    expect(trip.sample?.deals.length).toBeGreaterThan(0);
    expect(trip.sample!.deals.every((d) => d.dataKind === "sample")).toBe(true);
    expect(trip.sample!.days.filter((d) => d.price != null).length).toBeGreaterThan(1);
    expect(trip.from.city).toBeTruthy();
  });

  it("with a real source configured makes no provider call and shows no prices", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "test-key-not-used");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const trip = await featuredTrip();
    expect(trip.sample).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
