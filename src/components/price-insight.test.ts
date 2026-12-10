import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { annotateNotable } from "@/lib/deals/notable";
import type { Deal, PriceInsights } from "@/lib/types";
import { PriceInsight, priceInsightFor, withoutPriceInsights } from "./price-insight";

const NOW = Date.parse("2026-12-06T12:00:00Z");
const insights: PriceInsights = { source: "google_flights", priceLevel: "low", lowestPrice: 480, typicalRange: [620, 900], currency: "USD" };
const deal = (over: Partial<Deal> = {}): Deal => ({
  id: `d${Math.random()}`, provider: "serpapi", providerName: "Google Flights via SerpApi", dataKind: "live",
  origin: "JFK", destination: "LIS", departDate: "2027-01-22", returnDate: "2027-01-31", priceTotal: 500, priceIsEstimate: true,
  currency: "USD", adults: 2, cabin: "economy", stops: 0, fetchedAt: "2026-12-06T11:58:00Z", bookingUrl: "", bookingLabel: "x",
  priceInsights: insights, ...over,
});
const render = (deals: Deal[], currency = "USD", demo = false) =>
  renderToStaticMarkup(createElement(PriceInsight, { deals, currency, demo, now: NOW }));

describe("PriceInsight", () => {
  it("attributes Google's rating and typical range to Google", () => {
    const html = render([deal(), deal()]);
    expect(html).toContain("Google rates prices for this trip as low");
    expect(html).toContain("typical $620–$900");
    expect(html).not.toMatch(/below similar|you save|saving/i);
  });

  it("shows only the range when Google gives no level", () => {
    expect(render([deal({ priceInsights: { ...insights, priceLevel: undefined } })])).toContain("Google Flights: typical prices for this trip $620–$900");
  });

  it("is hidden when the insight's currency differs from the search currency", () => {
    expect(render([deal({ priceInsights: { ...insights, currency: "EUR" } })])).toBe("");
    expect(render([deal()], "EUR")).toBe("");
  });

  it("is hidden for demo, cached, non-SerpApi or stale results", () => {
    expect(render([deal()], "USD", true)).toBe("");
    expect(render([deal({ dataKind: "cached" })])).toBe("");
    expect(render([deal({ dataKind: "sample" })])).toBe("");
    expect(render([deal({ dataKind: "test" })])).toBe("");
    expect(render([deal({ provider: "travelpayouts" })])).toBe("");
    expect(render([deal({ fetchedAt: "2026-12-06T10:00:00Z" })])).toBe("");
    expect(render([deal({ priceInsights: undefined })])).toBe("");
  });

  it("is hidden when results span several SerpApi searches with different insights", () => {
    const other = deal({ departDate: "2027-01-23", priceInsights: { ...insights, priceLevel: "high" } });
    expect(priceInsightFor([deal(), other], "USD", false, NOW)).toBeNull();
  });

  it("never changes the below-similar annotation", () => {
    const base = Array.from({ length: 6 }, (_, i) => deal({ id: `n${i}`, priceTotal: 500 + i * 100, priceInsights: undefined, priceEvidence: "current_quote", priceCoverage: "fare_only" }));
    const withInsights = base.map(d => ({ ...d, priceInsights: { ...insights, priceLevel: "low" as const } }));
    expect(annotateNotable(withInsights).map(d => d.notable)).toEqual(annotateNotable(base).map(d => d.notable));
  });

  it("is hidden when another searched route or date pair has no insight", () => {
    const other = deal({ destination: "OPO", departDate: "2027-01-23", priceInsights: undefined });
    expect(render([deal(), other])).toBe("");
  });

  it("is hidden when two destinations share dates, even with identical insights", () => {
    expect(render([deal(), deal({ destination: "OPO" })])).toBe("");
  });

  it("is hidden when an insight has neither a level nor a range", () => {
    expect(render([deal({ priceInsights: { source: "google_flights", lowestPrice: 480, currency: "USD" } })])).toBe("");
  });

  it("strips insights before a deal is signed or saved", () => {
    const d = deal();
    const stripped = withoutPriceInsights(d);
    expect(stripped).not.toHaveProperty("priceInsights");
    expect(JSON.stringify(stripped)).not.toContain("google_flights");
    expect(d.priceInsights).toEqual(insights);
  });
});
