import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Deal } from "@/lib/types";
import { FareRow } from "./fare-row";

const deal = (over: Partial<Deal> = {}): Deal => ({
  id: "d1",
  provider: "demo",
  providerName: "Demo",
  dataKind: "sample",
  origin: "JFK",
  destination: "LIS",
  departDate: "2027-01-22",
  returnDate: "2027-01-31",
  departTime: "22:15",
  arriveTime: "10:30",
  arriveDayOffset: 1,
  durationMinutes: 435,
  stops: 0,
  priceTotal: 412,
  priceIsEstimate: false,
  currency: "USD",
  adults: 2,
  cabin: "economy",
  carrier: "TAP Air Portugal",
  flightNumbers: ["TP 202"],
  fetchedAt: new Date().toISOString(),
  bookingUrl: "",
  bookingLabel: "",
  ...over,
});

type Props = { deal: Deal; href?: string; aside?: ReactNode; footer?: ReactNode; selected?: boolean };
// Plain .ts so `npm test` (src/**/*.test.ts) collects it.
const row = (props: Props) => renderToStaticMarkup(createElement(FareRow, props));

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("FareRow", () => {
  it("shows the itinerary, price and honest labels", () => {
    const html = row({ deal: deal() });
    const t = text(html);
    expect(html).toMatch(/^<article/);
    expect(t).toContain("TAP Air Portugal");
    expect(t).toContain("TP 202");
    expect(t).toContain("22:15");
    expect(t).toContain("10:30 +1");
    expect(t).toContain("7h 15m");
    expect(t).toContain("Nonstop");
    expect(t).toContain("$412");
    expect(t).toContain("Sample data, not a real fare");
    expect(t).toContain("price total · coverage unknown · 2 travellers");
    expect(t).toContain("via Demo");
  });

  it("names the fare scope for fare-only and all-in prices", () => {
    expect(text(row({ deal: deal({ priceCoverage: "fare_only" }) }))).toContain("round-trip fare total");
    expect(text(row({ deal: deal({ priceCoverage: "all_in", returnDate: undefined }) }))).toContain("all-in one-way total");
  });

  it("labels cached prices as cached", () => {
    expect(text(row({ deal: deal({ dataKind: "cached", provider: "travelpayouts" }) }))).toContain("Cached price, may have changed");
  });

  it("shows the savings badge only for annotateNotable output", () => {
    expect(text(row({ deal: deal() }))).not.toContain("below similar");
    const notable = deal({ notable: { percentBelow: 14, baselineMedian: 480, sampleSize: 6, basis: "6 results on this route" } });
    const html = row({ deal: notable });
    expect(text(html)).toContain("14% below similar results");
    expect(html).toContain('title="Median of 6 results on this route"');
  });

  it("falls back to airports when times are missing and counts stops", () => {
    const t = text(row({ deal: deal({ departTime: undefined, arriveTime: undefined, stops: 2 }) }));
    expect(t).toContain("JFK");
    expect(t).toContain("LIS");
    expect(t).not.toContain("22:15");
    expect(t).toContain("2 stops");
  });

  it("gives screen readers one itinerary heading and marks the selected row", () => {
    const html = row({ deal: deal(), selected: true });
    expect(html).toContain('aria-current="true"');
    expect(html.match(/<h3/g)).toHaveLength(1);
    expect(text(html)).toContain("TAP Air Portugal, JFK to LIS");
  });

  it("renders the aside and footer slots", () => {
    const t = text(row({ deal: deal(), aside: createElement("p", null, "Check with airline"), footer: createElement("p", null, "Save"), href: "/deals/x" }));
    expect(t).toContain("Check with airline");
    expect(t).toContain("Save");
    expect(t).toContain("Details");
  });
});
