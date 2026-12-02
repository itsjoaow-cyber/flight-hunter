import { describe, expect, it } from "vitest";
import type { ExploreLead } from "@/lib/providers/serpapi";
import { huntInputs, nextDepth, parseSurprise, rankByPrice } from "./surprise";

const known = (c: string) => ["NYC", "JFK"].includes(c);
const now = new Date("2026-12-02T15:00:00Z");
const plan = (raw: Record<string, string>) => {
  const r = parseSurprise(raw, known, now);
  if (!r.ok) throw new Error("not ok");
  return r.plan;
};
const lead = (destination: string, price: number, country = "United States"): ExploreLead => ({ destination, name: destination, country, departDate: "2026-12-10", returnDate: "2026-12-13", price, currency: "USD" });

describe("Surprise Me", () => {
  it("needs only an origin, with sensible defaults", () => {
    expect(parseSurprise({}, known, now)).toEqual({ ok: false });
    expect(parseSurprise({ origin: "ZZZ" }, known, now)).toMatchObject({ ok: false, error: expect.any(String) });
    const p = plan({ origin: "nyc" });
    expect(p).toMatchObject({ origin: "NYC", window: "30", length: "2-7", depth: "quick", adults: 1, cabin: "economy", oneWay: false, currency: "USD" });
    // Next 30 days from tomorrow, split by calendar month.
    expect(p.months).toEqual([{ start: "2026-12-03", end: "2026-12-31" }, { start: "2027-01-01", end: "2027-01-01" }]);
  });

  it("rejects junk values instead of passing them on", () => {
    const p = plan({ origin: "JFK", window: "999", adults: "50", cabin: "rocket", maxPrice: "-3", currency: "XXX" });
    expect(p).toMatchObject({ window: "30", adults: 9, cabin: "economy", maxPrice: undefined, currency: "USD" });
  });

  it("spends one Explore request per month the depth allows, and offers the rest", () => {
    const p = plan({ origin: "NYC", window: "90" });
    expect(p.months).toHaveLength(4);
    expect(huntInputs(p)).toMatchObject({ remaining: 3, searched: [{ destinations: ["ANY"], windowStart: "2026-12-03", windowEnd: "2026-12-31", tripMin: 2, tripMax: 7 }] });
    expect(huntInputs({ ...p, depth: "max" }).searched).toHaveLength(3);
    expect(nextDepth(p)).toBe("deep");
    expect(nextDepth({ ...p, depth: "max" })).toBeNull();
    expect(nextDepth(plan({ origin: "NYC", window: "7" }))).toBeNull(); // one month already covers it
  });

  it("ranks strictly by price: domestic and international compete, no diversity tweaks", () => {
    const r = rankByPrice([
      [lead("IST", 289, "Türkiye"), lead("PHX", 79), lead("LIS", 315, "Portugal")],
      [lead("MIA", 98), lead("PHX", 120), lead("GRU", 329, "Brazil"), lead("IST", 250, "Türkiye")],
    ]);
    expect(r.map((l) => `${l.destination}:${l.price}`)).toEqual(["PHX:79", "MIA:98", "IST:250", "LIS:315", "GRU:329"]);
  });
});
