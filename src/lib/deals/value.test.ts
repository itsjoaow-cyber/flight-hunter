import { describe, expect, it } from "vitest";
import type { Deal } from "@/lib/types";
import { valueScores } from "./value";

const mk = (id: string, price: number, extra: Partial<Deal> = {}) =>
  ({
    id, provider: "t", providerName: "T", dataKind: "live", origin: "JFK", destination: "AUA", departDate: "2027-03-05",
    priceTotal: price, priceIsEstimate: false, currency: "USD", adults: 2, cabin: "economy", stops: 0, fetchedAt: "2026-12-01T00:00:00Z",
    bookingUrl: "", bookingLabel: "x", ...extra,
  }) as Deal;

describe("valueScores", () => {
  it("adds 25 per extra hour over the fastest fare and 40 per stop", () => {
    const s = valueScores([mk("fast", 300, { durationMinutes: 240 }), mk("slow", 250, { durationMinutes: 420, stops: 1 })]);
    expect(s.get("fast")).toBe(300);
    expect(s.get("slow")).toBe(250 + 25 * 3 + 40);
  });

  it("only measures extra time within the same data kind and currency", () => {
    const s = valueScores([mk("usd", 200, { durationMinutes: 600 }), mk("eur", 200, { durationMinutes: 120, currency: "EUR" }), mk("cached", 100, { durationMinutes: 60, dataKind: "cached" })]);
    expect(s.get("usd")).toBe(200);
    expect(s.get("eur")).toBe(200);
    expect(s.get("cached")).toBe(100);
  });

  it("skips the time term but still counts stops when a fare has no duration", () => {
    const s = valueScores([mk("none", 180, { stops: 2 }), mk("timed", 200, { durationMinutes: 300, stops: 1 })]);
    expect(s.get("none")).toBe(260); // 180 + 2 stops × 40
    expect(s.get("timed")).toBe(240);
  });
});
