import { describe, expect, it } from "vitest";
import { MemoryStore, emptyDb } from "@/lib/store/memory";
import type { Deal, PriceObservation, SearchInput } from "@/lib/types";
import { cheapest, pickDue, recordCheck, recordMatchingChecks, shouldNotify, summarizeHistory } from "./tracking";

const U = "00000000-0000-4000-8000-00000000000a";
const params: SearchInput = {
  origin: "LIS", destinations: ["BCN"], dateMode: "exact", departDate: "2027-01-10", oneWay: true,
  adults: 1, cabin: "economy", currency: "EUR", directOnly: false,
};
const deal = (priceTotal: number, over: Partial<Deal> = {}) =>
  ({ id: `d${priceTotal}`, provider: "duffel", dataKind: "live", priceCoverage: "fare_only", priceTotal, currency: "EUR", adults: 1, departDate: "2027-01-10", ...over }) as Deal;
let seq = 0;
const ob = (priceTotal: number, over: Partial<PriceObservation> = {}): PriceObservation => ({
  id: String(seq++), ownerId: U, targetType: "alert", targetId: "t", observedAt: "2026-12-01T00:00:00Z", priceTotal,
  currency: "EUR", dataKind: "live", priceCoverage: "fare_only", provider: "duffel", adults: 1, departDate: "2027-01-10", returnDate: null, ...over,
});

describe("summarizeHistory", () => {
  it("compares only observations with the latest's currency, data kind and price coverage", () => {
    const h = summarizeHistory([ob(90), ob(50, { dataKind: "sample" }), ob(10, { currency: "USD" }), ob(100)])!;
    expect(h.change).toBe(-10);
    expect(h.lowest).toBe(90);
    expect(h.series).toHaveLength(2);
    expect(h.real).toBe(true);
  });

  it("never mixes all-in, fare-only, and legacy unknown trends", () => {
    const h = summarizeHistory([ob(90), ob(40, { priceCoverage: "all_in" }), ob(20, { priceCoverage: undefined }), ob(100)])!;
    expect(h.series.map((x) => x.priceTotal)).toEqual([90, 100]);
    expect(h.lowest).toBe(90);
  });

  it("does not produce a trend or real change for legacy unknown scope", () => {
    const h = summarizeHistory([ob(40, { priceCoverage: undefined }), ob(60, { priceCoverage: undefined })])!;
    expect(h.series).toHaveLength(1);
    expect(h.change).toBeNull();
    expect(h.real).toBe(false);
  });

  it("marks sample and sandbox history as not real", () => {
    expect(summarizeHistory([ob(40, { dataKind: "sample" }), ob(60, { dataKind: "sample" })])!.real).toBe(false);
    expect(summarizeHistory([ob(40, { dataKind: "test" })])!.real).toBe(false);
  });

  it("has no change on the first comparable check, and rounds to cents", () => {
    expect(summarizeHistory([ob(10, { dataKind: "cached" }), ob(20)])!.change).toBeNull();
    expect(summarizeHistory([ob(100.1), ob(100.3)])!.change).toBe(-0.2);
    expect(summarizeHistory([])).toBeNull();
  });
});

describe("shouldNotify", () => {
  const n = (priceTotal: number, dataKind: Deal["dataKind"] = "live", priceCoverage: Deal["priceCoverage"] = "fare_only") =>
    ({ id: "n", ownerId: U, alertId: "a", priceTotal, currency: "EUR", dataKind, priceCoverage, createdAt: "", readAt: null });
  it("needs the target met and a lower price than the last notification of the same kind", () => {
    expect(shouldNotify(50, ob(60), [])).toBe(false);
    expect(shouldNotify(50, ob(50), [])).toBe(true);
    expect(shouldNotify(50, ob(45), [n(45)])).toBe(false);
    expect(shouldNotify(50, ob(44), [n(45)])).toBe(true);
    expect(shouldNotify(50, ob(45), [n(30, "sample")])).toBe(true);
    expect(shouldNotify(50, ob(45, { dataKind: "test" }), [])).toBe(false); // sandbox never notifies
    expect(shouldNotify(50, ob(45), [n(45)], [{ priceTotal: 70, currency: ob(45).currency, dataKind: ob(45).dataKind, priceCoverage: "fare_only", observedAt: "9999-01-01T00:00:00Z" }])).toBe(true); // back above target, then down again
    expect(shouldNotify(50, ob(10, { priceCoverage: undefined }), [])).toBe(false); // unknown scope never creates a trusted hit
    expect(shouldNotify(50, ob(45), [n(30, "live", "all_in")])).toBe(true); // different scope is a separate history
  });
});

describe("cheapest scope policy", () => {
  it("chooses evidence scope before numeric price", () => {
    expect(cheapest([deal(20, { priceCoverage: "unknown" }), deal(40, { priceCoverage: "fare_only" }), deal(80, { priceCoverage: "all_in", dataKind: "cached" })], "EUR")?.priceTotal).toBe(80);
    expect(cheapest([deal(20, { priceCoverage: "unknown" }), deal(40, { priceCoverage: "fare_only" })], "EUR")?.priceTotal).toBe(40);
  });
});

describe("pickDue", () => {
  const now = Date.parse("2026-12-01T12:00:00Z");
  const at = (h: number | null) => ({ lastCheckedAt: h == null ? null : new Date(now - h * 3_600_000).toISOString() });
  it("skips alerts checked in the last 6 hours and caps at 3, oldest first", () => {
    const r = pickDue([at(1), at(7), at(null), at(30), at(5.9), at(10)], now);
    expect(r.due).toEqual([at(null), at(30), at(10)]);
    expect(r.recent).toBe(2);
    expect(r.waiting).toBe(1);
  });
});

describe("recordCheck", () => {
  it("records the cheapest same-currency fare and notifies once per new low", async () => {
    const store = new MemoryStore(emptyDb(), U);
    const alert = await store.createAlert("x", params, 50);
    const check = (deals: Deal[]) => recordCheck(store, { kind: "alert", alert }, deals);

    expect((await check([deal(60), deal(10, { currency: "USD" })])).notified).toBe(false);
    expect((await check([deal(45), deal(48)])).notified).toBe(true);
    expect((await check([deal(45)])).notified).toBe(false); // duplicate
    expect((await check([deal(47)])).notified).toBe(false); // higher than last notified
    expect((await check([deal(40)])).notified).toBe(true);
    expect((await check([deal(5, { currency: "USD" })])).best).toBeNull();

    // The repeated 45 within 30 minutes is not logged twice.
    expect((await store.listObservations(alert.id)).map((o) => o.priceTotal)).toEqual([40, 47, 45, 60]);
    expect((await store.listNotifications()).map((n) => n.priceTotal)).toEqual([40, 45]);
    expect((await store.listAlerts())[0].lastPrice).toBeNull();
  });

  it("deduplicates against the newest matching scope even when another scope intervenes", async () => {
    const store = new MemoryStore(emptyDb(), U);
    const alert = await store.createAlert("x", params, 100);
    await recordCheck(store, { kind: "alert", alert }, [deal(40, { priceCoverage: "fare_only" })]);
    await recordCheck(store, { kind: "alert", alert }, [deal(80, { priceCoverage: "all_in" })]);
    await recordCheck(store, { kind: "alert", alert }, [deal(40, { priceCoverage: "fare_only" })]);
    expect((await store.listObservations(alert.id)).map((x) => [x.priceTotal, x.priceCoverage])).toEqual([
      [80, "all_in"],
      [40, "fare_only"],
    ]);
  });

  it("logs a matching signed-in search against saved searches and alerts with the same parameters", async () => {
    const store = new MemoryStore(emptyDb(), U);
    const s = await store.saveSearch("s", params, null);
    const other = await store.saveSearch("o", { ...params, adults: 2 }, null);
    const alert = await store.createAlert("a", params, 100);
    await recordMatchingChecks(store, { ...params, compareMarket: "gb" }, [deal(80, { dataKind: "sample" })]);
    expect(await store.listObservations(s.id)).toHaveLength(1);
    expect(await store.listObservations(other.id)).toHaveLength(0);
    expect(await store.listObservations(alert.id)).toHaveLength(1);
    expect((await store.listNotifications())[0].dataKind).toBe("sample");
  });
});
