import { describe, expect, it } from "vitest";
import { handoffFor, tripSummary } from "./airlines";

describe("handoffFor", () => {
  it("knows only airlines verified by a live click-through", () => {
    expect(handoffFor("American").kind).toBe("cart");
    expect(handoffFor("COPA")).toMatchObject({ kind: "search", blocksEmbedded: true });
    expect(handoffFor("Copa Airlines").kind).toBe("search");
    expect(handoffFor("American (Brazil market)").kind).toBe("unverified"); // only the US market was tested
    expect(handoffFor("JetBlue")).toEqual({ kind: "unverified" });
  });
});

describe("tripSummary", () => {
  it("lists seller, every flight, party and quoted total", () => {
    const text = tripSummary(
      { adults: 2, currency: "USD", segments: [{ flight: "CM 813", airline: "Copa", from: "JFK", to: "PTY", depart: "2027-03-05 06:46", arrive: "12:20" }] },
      { seller: "COPA", fareBrand: "Economy Basic", price: 760 },
    );
    expect(text).toBe("COPA · Economy Basic\nCM 813  JFK 2027-03-05 06:46 → PTY 12:20\n2 adults · quoted total 760 USD incl. taxes, before bags");
  });
});
