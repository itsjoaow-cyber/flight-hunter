import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Deal } from "@/lib/types";
import { ResultItem } from "./result-item";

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

// Plain .ts so `npm test` (src/**/*.test.ts) collects it.
const render = (props: Parameters<typeof ResultItem>[0]) => renderToStaticMarkup(createElement(ResultItem, props));
/** The markup of one view: from its wrapper to the next view or the controls (`aside`/`footer` use `mt-3` wrappers). */
const view = (html: string, name: "card" | "row") => {
  const start = html.indexOf(`data-result-view="${name}"`);
  const end = name === "card" ? html.indexOf('data-result-view="row"') : html.indexOf('<div class="mt-3">', start);
  return html.slice(start, end === -1 ? undefined : end);
};
const count = (html: string, needle: string) => html.split(needle).length - 1;

describe("ResultItem", () => {
  it("is one article with the card view below xl and the fare-row view from xl", () => {
    const html = render({ deal: deal() });
    expect(count(html, "<article")).toBe(1);
    expect(html).toContain('class="xl:hidden" data-result-view="card"');
    expect(html).toContain('class="@container hidden xl:block" data-result-view="row"');
    expect(html).toContain("data-fare-row-grid");
  });

  it("renders booking and save controls exactly once, outside both views", () => {
    const html = render({ deal: deal(), aside: createElement("button", { id: "check" }, "Check"), footer: createElement("select", { id: "save" }) });
    expect(count(html, 'id="check"')).toBe(1);
    expect(count(html, 'id="save"')).toBe(1);
    expect(view(html, "card")).not.toContain('id="check"');
    expect(view(html, "row")).not.toContain('id="check"');
  });

  it("keeps every honest label in both views", () => {
    const html = render({ deal: deal({ priceCoverage: "fare_only" }), ribbon: "Lowest fare price found" });
    for (const name of ["card", "row"] as const) {
      const v = view(html, name);
      expect(v, name).toContain("Sample data, not a real fare");
      expect(v, name).toContain("round-trip fare total");
      expect(v, name).toMatch(/avg (per traveller|each)/);
      expect(v, name).toContain("via Demo");
      expect(v, name).toContain("Lowest fare price found");
    }
  });

  it("shows the warm saving badge only from annotateNotable output, in both views", () => {
    expect(render({ deal: deal() })).not.toContain("below similar");
    const html = render({ deal: deal({ notable: { percentBelow: 18, baselineMedian: 502, sampleSize: 6, basis: "6 similar results" } }) });
    expect(count(html, "18% below similar results")).toBe(2);
  });
});
