import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PriceObservation } from "@/lib/types";
import { PriceHistory } from "./price-history";

const observation = (priceCoverage: PriceObservation["priceCoverage"]): PriceObservation => ({
  id: "o1",
  ownerId: "u1",
  targetType: "alert",
  targetId: "a1",
  observedAt: "2026-12-03T12:00:00Z",
  priceTotal: 199,
  currency: "USD",
  dataKind: "live",
  priceCoverage,
  provider: "serpapi",
  adults: 1,
  departDate: "2027-01-10",
  returnDate: "2027-01-13",
});

describe("PriceHistory price coverage wording", () => {
  it("warns that fare-only history may exclude baggage", () => {
    const html = renderToStaticMarkup(<PriceHistory observations={[observation("fare_only")]} />);
    expect(html).toContain("Fare total · bags may cost extra");
    expect(html).toContain("fare total · bags may cost extra");
  });

  it("suppresses trend and savings claims for legacy unknown coverage", () => {
    const html = renderToStaticMarkup(<PriceHistory observations={[observation(undefined)]} />);
    expect(html).toContain("Price coverage unknown");
    expect(html).toContain("No trend or savings claim without confirmed price coverage");
    expect(html).not.toContain("Lowest seen");
  });
});
