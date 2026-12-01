import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SearchOutcome } from "@/lib/providers";
import type { Deal } from "@/lib/types";
import { MarketComparison } from "./market-comparison";

const outcome = (status: "searched" | "failed"): SearchOutcome => ({
  deals: [], notices: [], providers: [], demo: false,
  coverage: [{ id: "serpapi", name: "Google Flights via SerpApi", kind: "live", status, reason: status === "failed" ? "SerpApi could not run this search" : undefined, results: {}, carriers: [] }],
});
const d = (price: number) => ({ priceTotal: price, flightNumbers: ["AA 1444", "AA 616"] }) as Deal;
const render = (o: SearchOutcome, twins = new Map<Deal, Deal>()) =>
  renderToStaticMarkup(createElement(MarketComparison, { a: "us", b: "br", outcomeB: o, twins, onlyA: 2, onlyB: 1, currency: "USD" })).replace(/<[^>]+>/g, "");

describe("MarketComparison", () => {
  it("says plainly when the second market failed and shows only the first", () => {
    const text = render(outcome("failed"));
    expect(text).toContain("Brazil market could not be checked (SerpApi could not run this search). Showing United States results only.");
    expect(text).not.toContain("identical itinerar");
  });

  it("counts identical itineraries and missing coverage without naming a cheapest fare", () => {
    const text = render(outcome("searched"), new Map([[d(638), d(610)], [d(700), d(700)]]));
    expect(text).toContain("2 identical itineraries found in both markets: lower in Brazil for 1, lower in United States for 0, same for 1.");
    expect(text).toContain("AA 1444 · AA 616 United States $638 vs Brazil $610");
    expect(text).toContain("2 itineraries only in United States results, 1 only in Brazil results");
    expect(text).toContain("no fare is called cheapest");
  });
});
