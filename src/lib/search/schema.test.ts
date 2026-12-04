import { describe, expect, it } from "vitest";
import data from "@/data/airports.json";
import { createIndex, type AirportData } from "@/lib/airports";
import { datePairs, parseSearch, searchToParams } from "./schema";

const now = new Date("2026-12-01T12:00:00Z");
const ok = (input: Record<string, unknown>) => {
  const r = parseSearch(input, now);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.value;
};
const errs = (input: Record<string, unknown>) => {
  const r = parseSearch(input, now);
  return r.ok ? {} : r.errors;
};

describe("parseSearch", () => {
  it("accepts a normal round trip and normalises codes", () => {
    const v = ok({ origin: "lis", to: "bcn, ath", depart: "2026-12-10", return: "2026-12-14" });
    expect(v.origin).toBe("LIS");
    expect(v.destinations).toEqual(["BCN", "ATH"]);
    expect(v.adults).toBe(1);
    expect(v.cabin).toBe("economy");
    expect(v.market).toBe("us");
  });

  it("uses plain-language messages for missing origin or destination", () => {
    const e = errs({ depart: "2026-12-10", return: "2026-12-14" });
    expect(e.origin).toBe("Choose your departure airport or city");
    expect(e.to).toBe("Add a destination or choose Anywhere");
    expect(JSON.stringify(e)).not.toMatch(/expected string|undefined/);
  });

  it("supports anywhere", () => {
    expect(ok({ origin: "LIS", to: "anywhere", depart: "2026-12-10", oneWay: "1" }).destinations).toEqual(["ANY"]);
  });

  it("explains invalid combinations", () => {
    expect(errs({ origin: "LISBON", to: "BCN" }).origin).toBeTruthy();
    expect(errs({ origin: "LIS", to: "BCN", depart: "2027-02-30", oneWay: "1" }).depart).toMatch(/Invalid date/); // not rolled over to March 2
    expect(errs({ origin: "LIS", to: "BCN", depart: "2027-03-05", return: "2027-02-30" }).return).toMatch(/Invalid date/); // not "must be after departure"
    expect(errs({ origin: "LIS", to: "LIS", depart: "2026-12-10", oneWay: "1" }).to).toMatch(/same as origin/);
    expect(errs({ origin: "LIS", to: "A,B,C", depart: "2026-12-10", oneWay: "1" }).to).toBeTruthy();
    expect(errs({ origin: "LIS", to: "AAA,BBB,CCC,DDD,EEE,FFF", depart: "2026-12-10", oneWay: "1" }).to).toMatch(/Up to 5/);
    expect(errs({ origin: "LIS", to: "BCN", depart: "2026-11-01", oneWay: "1" }).depart).toMatch(/past/);
    expect(errs({ origin: "LIS", to: "BCN", depart: "2026-12-10", return: "2026-12-05" }).return).toMatch(/after departure/);
    expect(errs({ origin: "LIS", to: "BCN", depart: "2026-12-10" }).return).toMatch(/one-way/);
    expect(errs({ origin: "LIS", to: "BCN", depart: "2026-12-10", oneWay: "1", adults: "12" }).adults).toBeTruthy();
    expect(errs({ origin: "LIS", to: "BCN", dateMode: "flexible", from: "2026-12-10", until: "2027-03-30" }).until).toMatch(/limited/);
    expect(errs({ origin: "LIS", to: "BCN", dateMode: "flexible", from: "2026-12-10", until: "2026-12-20", tripMin: "7", tripMax: "3" }).tripMax).toBeTruthy();
    expect(errs({ origin: "LIS", to: "BCN", depart: "2026-12-10", oneWay: "1", cabin: "suite" }).cabin).toBeTruthy();
    expect(errs({ origin: "LIS", to: "BCN", depart: "2026-12-10", oneWay: "1", market: "xx" }).market).toBeTruthy();
    expect(errs({ origin: "LIS", to: "BCN", depart: "2026-12-10", oneWay: "1", currency: "BTC" }).currency).toBeTruthy();
  });

  it("validates the comparison market and keeps it to one search per market", () => {
    const base = { origin: "JFK", to: "AUA", depart: "2027-03-05", return: "2027-03-08", market: "us" };
    expect(ok({ ...base, compare: "br" }).compareMarket).toBe("br");
    expect(ok(Object.fromEntries(searchToParams(ok({ ...base, compare: "br" }))))).toEqual(ok({ ...base, compare: "br" }));
    expect(errs({ ...base, compare: "us" }).compare).toMatch(/different market/);
    expect(errs({ ...base, to: "AUA,CUR", compare: "br" }).compare).toMatch(/one destination/);
    expect(errs({ origin: "JFK", to: "AUA", dateMode: "flexible", from: "2027-03-01", until: "2027-03-20", compare: "br" }).compare).toMatch(/exact dates/);
  });

  it("round-trips through URL params", () => {
    const v = ok({ origin: "LIS", to: "BCN", dateMode: "flexible", from: "2026-12-10", until: "2026-12-30", tripMin: "2", tripMax: "4", maxPrice: "200", market: "br", currency: "JPY", direct: "1" });
    expect(v.market).toBe("br");
    expect(v.currency).toBe("JPY");
    expect(ok(Object.fromEntries(searchToParams(v)))).toEqual(v);
  });
});

describe("metro-aware validation and saved-search compatibility", () => {
  const idx = createIndex(data as unknown as AirportData);
  const parse = (q: Record<string, unknown>) => parseSearch(q, now, idx);

  it("rejects a destination inside the origin's metro (NYC → EWR)", () => {
    const r = parse({ origin: "NYC", to: "EWR", depart: "2026-12-10", oneWay: "1" });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.to).toMatch(/shares an airport/);
    expect(parse({ origin: "JFK", to: "LGA", depart: "2026-12-10", oneWay: "1" }).ok).toBe(true);
  });

  it("accepts metro and multi-destination codes", () => {
    const r = parse({ origin: "NYC", to: "PAR,LON,LIS", depart: "2026-12-10", return: "2026-12-15" });
    expect(r.ok && r.value.destinations).toEqual(["PAR", "LON", "LIS"]);
  });

  it("re-opens searches saved before the picker existed, including codes not in the dataset", () => {
    // Shapes exactly as stored by the previous version (SearchInput JSON).
    const legacy = [
      { origin: "LIS", destinations: ["MRK", "ATH"], dateMode: "flexible", windowStart: "2026-12-20", windowEnd: "2027-01-19", tripMin: 3, tripMax: 5, oneWay: false, adults: 1, cabin: "economy", currency: "EUR", directOnly: false },
      { origin: "LIS", destinations: ["ANY"], dateMode: "exact", departDate: "2026-12-10", oneWay: true, adults: 2, cabin: "economy", currency: "EUR", directOnly: false },
    ] as const;
    for (const s of legacy) {
      const r = parse(Object.fromEntries(searchToParams(s as never)));
      expect(r.ok && r.value).toEqual({ ...s, market: "us" });
    }
  });
});

describe("datePairs", () => {
  it("samples a flexible window within the request budget", () => {
    const v = ok({ origin: "LIS", to: "BCN", dateMode: "flexible", from: "2026-12-10", until: "2027-01-09", tripMin: "3", tripMax: "7" });
    const pairs = datePairs(v, 6);
    expect(pairs.length).toBeLessThanOrEqual(6);
    for (const p of pairs) {
      expect(p.depart >= "2026-12-10" && p.depart <= "2027-01-09").toBe(true);
      const nights = (Date.parse(p.ret!) - Date.parse(p.depart)) / 86_400_000;
      expect(nights).toBeGreaterThanOrEqual(3);
      expect(nights).toBeLessThanOrEqual(7);
    }
  });
});

describe("discovery region", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  const q = { origin: "JFK", depart: "2027-03-05", return: "2027-03-08", region: "europe" };
  it("keeps a region only for anywhere searches and round-trips it through the URL", () => {
    const any = parseSearch({ ...q, to: "ANY" }, now);
    if (!any.ok) throw new Error(JSON.stringify(any.errors));
    expect(any.value.region).toBe("europe");
    expect(searchToParams(any.value).get("region")).toBe("europe");
    const fixed = parseSearch({ ...q, to: "AUA" }, now);
    expect(fixed.ok && fixed.value.region).toBeUndefined();
    expect(parseSearch({ ...q, to: "ANY", region: "mars" }, now).ok).toBe(false);
  });
});
