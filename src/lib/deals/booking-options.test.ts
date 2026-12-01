import { describe, expect, it } from "vitest";
import type { BookingOption } from "@/lib/providers/serpapi";
import { groupBookingOptions } from "./booking-options";

const quote = (price: number, airline: boolean, handoffToken?: string): BookingOption =>
  ({ price, airline, seller: "Fixture", baggage: [], terms: [], handoffToken });

describe("online airline fare ranking", () => {
  it("ranks online airline fares even when a phone quote and an agency are cheaper", () => {
    const quotes = [quote(950, true, "second"), quote(400, false, "agency"), quote(510, true), quote(900, true, "first")];
    const groups = groupBookingOptions(quotes);
    expect(groups.online.map(o => o.price)).toEqual([900, 950]);
    expect(groups.offline).toEqual([quotes[2]]);
    expect(groups.agencies).toEqual([quotes[1]]);
    expect(quotes[0].price).toBe(950);
  });

  it("reports empty online coverage when only unlinked options exist", () => {
    expect(groupBookingOptions([quote(500, true), quote(450, false)]).online).toEqual([]);
    expect(groupBookingOptions([]).online).toEqual([]);
  });
});
