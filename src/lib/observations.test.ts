import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { getObservation, obsKey, recordObservation } from "./observations";
import type { Deal, SearchInput } from "./types";

const input: SearchInput = { origin: "NYC", destinations: ["PAR"], dateMode: "exact", departDate: "2027-02-10", returnDate: "2027-02-17", oneWay: false, adults: 2, cabin: "economy", currency: "USD", directOnly: false };
const deal = (p: Partial<Deal>) => ({ departDate: "2027-02-10", returnDate: "2027-02-17", priceTotal: 500, priceIsEstimate: false, currency: "USD", dataKind: "live", priceEvidence: "current_quote", priceCoverage: "fare_only", fetchedAt: new Date().toISOString(), ...p }) as Deal;
const key = obsKey(input, "2027-02-10", "2027-02-17");

describe("fare observations", () => {
  it("keeps the cheapest real fare of the best data kind for the exact dates", () => {
    recordObservation(input, [deal({ priceTotal: 600 }), deal({ priceTotal: 450 }), deal({ priceTotal: 100, dataKind: "cached" }), deal({ priceTotal: 50, priceIsEstimate: true })], false, ["serpapi", "duffel"]);
    expect(getObservation(key)).toMatchObject({ price: 450, dataKind: "live", sources: "duffel,serpapi" });
  });

  it("chooses a coverage scope before numeric price", () => {
    const scopedKey = obsKey(input, "2027-06-01", "2027-06-08");
    const scopedInput = { ...input, departDate: "2027-06-01", returnDate: "2027-06-08" };
    recordObservation(
      scopedInput,
      [
        deal({ departDate: "2027-06-01", returnDate: "2027-06-08", priceTotal: 300, priceCoverage: "all_in", dataKind: "cached" }),
        deal({ departDate: "2027-06-01", returnDate: "2027-06-08", priceTotal: 100, priceCoverage: "fare_only" }),
        deal({ departDate: "2027-06-01", returnDate: "2027-06-08", priceTotal: 50, priceCoverage: "unknown" }),
      ],
      false,
      ["serpapi"],
    );
    expect(getObservation(scopedKey)).toMatchObject({ price: 300, priceCoverage: "all_in" });
  });

  it("does not record an unverified price lead", () => {
    const unverifiedKey = obsKey(input, "2027-05-01", "2027-05-08");
    const unverifiedInput = { ...input, departDate: "2027-05-01", returnDate: "2027-05-08" };
    recordObservation(unverifiedInput, [deal({ departDate: "2027-05-01", returnDate: "2027-05-08", priceTotal: 100, priceEvidence: "unverified" })], false, ["public"]);
    expect(getObservation(unverifiedKey)).toBeUndefined();
  });

  it("records 'no flights' for an empty result, and ignores flexible searches", () => {
    const k2 = obsKey(input, "2027-03-01", "2027-03-08");
    const i2 = { ...input, departDate: "2027-03-01", returnDate: "2027-03-08" };
    recordObservation(i2, [], false, ["serpapi"]);
    expect(getObservation(k2)).toMatchObject({ none: true });
    recordObservation({ ...input, dateMode: "flexible", departDate: "2027-04-01" }, [deal({})], false, ["serpapi"]);
    expect(getObservation(obsKey(input, "2027-04-01", "2027-02-17"))).toBeUndefined();
  });

  it("expires after 12 hours", () => {
    expect(getObservation(key, Date.now() + 13 * 3600_000)).toBeUndefined();
  });
});
