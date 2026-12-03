import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Deal } from "@/lib/types";
import { DealCard, priceLabel } from "./deal-card";

const deal = (extra: Partial<Deal> = {}): Deal => ({
  id: "fixture",
  provider: "fixture",
  providerName: "Fixture",
  dataKind: "live",
  priceEvidence: "current_quote",
  priceCoverage: "fare_only",
  origin: "JFK",
  destination: "AUA",
  departDate: "2027-03-05",
  returnDate: "2027-03-08",
  priceTotal: 500,
  priceIsEstimate: false,
  currency: "USD",
  adults: 2,
  cabin: "economy",
  stops: 1,
  fetchedAt: "2026-12-03T00:00:00Z",
  bookingUrl: "",
  bookingLabel: "fixture",
  ...extra,
});

const render = (d: Deal) => renderToStaticMarkup(createElement(DealCard, { deal: d }));

describe("DealCard price coverage", () => {
  it("renders exact visible scope wording without upgrading missing evidence", () => {
    expect(render(deal({ priceCoverage: "all_in" }))).toMatch(/>All-in total<\/span>/);
    expect(render(deal({ priceCoverage: "fare_only" }))).toMatch(/>Fare total · bags may cost extra<\/span>/);
    expect(render(deal({ priceCoverage: "unknown" }))).toMatch(/>Price coverage unknown<\/span>/);
    expect(render(deal({ priceCoverage: undefined }))).toMatch(/>Price coverage unknown<\/span>/);
  });

  it("uses all-in wording only for explicit all-in coverage", () => {
    expect(priceLabel(deal({ priceCoverage: "all_in" }))).toBe("all-in round-trip total");
    expect(priceLabel(deal({ priceCoverage: "fare_only" }))).toBe("round-trip fare total");
    expect(priceLabel(deal({ priceCoverage: undefined }))).toBe("price total · coverage unknown");
  });
});

describe("DealCard connection protection", () => {
  it("renders every connecting-itinerary evidence state in plain language", () => {
    expect(render(deal({ connectionProtection: "protected" }))).toMatch(/>Protected connection<\/span>/);

    const selfTransfer = render(deal({ connectionProtection: "self_transfer" }));
    expect(selfTransfer).toMatch(/>Self-transfer · separate tickets<\/span>/);

    expect(render(deal({ connectionProtection: "unknown" }))).toMatch(/>Connection protection unknown<\/span>/);
    expect(render(deal({ connectionProtection: undefined }))).toMatch(/>Connection protection unknown<\/span>/);
  });

  it("does not show a connection warning for a nonstop itinerary", () => {
    const html = render(deal({ stops: 0, connectionProtection: "unknown" }));
    expect(html).not.toContain("Connection protection");
    expect(html).not.toContain("Self-transfer");
    expect(html).not.toContain("Protected connection");
  });
});
