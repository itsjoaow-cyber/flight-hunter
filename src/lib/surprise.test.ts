import { describe, expect, it } from "vitest";
import type { ExploreLead } from "@/lib/providers/serpapi";
import { LENGTHS, huntInputs, nextDepth, parseSurprise, rankByPrice, sampleLeads } from "./surprise";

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
    expect(p).toMatchObject({ origin: "NYC", window: "30", length: "week", depth: "quick", adults: 1, cabin: "economy", oneWay: false, currency: "USD" });
    // Next 30 days from tomorrow; the 1-day January tail is not worth a paid request.
    expect(p.months).toEqual([{ start: "2026-12-03", end: "2026-12-31" }]);
    expect(plan({ origin: "NYC", window: "60" }).months).toEqual([{ start: "2026-12-03", end: "2026-12-31" }, { start: "2027-01-01", end: "2027-01-31" }]);
  });

  it("rejects junk values instead of passing them on", () => {
    const p = plan({ origin: "JFK", window: "999", adults: "50", cabin: "rocket", maxPrice: "-3", currency: "XXX" });
    expect(p).toMatchObject({ window: "30", adults: 9, cabin: "economy", maxPrice: undefined, currency: "USD" });
  });

  it("spends one Explore request per month the depth allows, and offers the rest", () => {
    const p = plan({ origin: "NYC", window: "90" });
    expect(p.months).toHaveLength(3); // Dec, Jan, Feb; the 2-day March tail is dropped
    expect(huntInputs(p)).toMatchObject({ remaining: 2, searched: [{ destinations: ["ANY"], windowStart: "2026-12-03", windowEnd: "2026-12-31", tripMin: 5, tripMax: 8 }] });
    expect(huntInputs({ ...p, depth: "max" })).toMatchObject({ remaining: 0, searched: { length: 3 } });
    expect(huntInputs({ ...p, oneWay: true, length: "weekend" }).searched[0]).toMatchObject({ tripMin: 5, tripMax: 8 }); // same request whatever the length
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

  it("demo sample trips stay inside the selected trip length", () => {
    for (const length of Object.keys(LENGTHS) as (keyof typeof LENGTHS)[]) {
      const { min, max } = LENGTHS[length];
      for (const l of sampleLeads({ ...plan({ origin: "NYC", length }), adults: 2 })) {
        const nights = (Date.parse(l.returnDate!) - Date.parse(l.departDate)) / 86_400_000;
        expect(nights, `${length} ${l.destination}`).toBeGreaterThanOrEqual(min);
        expect(nights).toBeLessThanOrEqual(max);
      }
    }
    expect(sampleLeads({ ...plan({ origin: "NYC" }), oneWay: true })[0].returnDate).toBeUndefined();
  });
});
