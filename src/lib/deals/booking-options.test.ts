import { describe, expect, it } from "vitest";
import type { BookingOption } from "@/lib/providers/serpapi";
import { groupBookingOptions } from "./booking-options";

const quote = (
  price: number,
  airline: boolean,
  handoffToken?: string,
  over: Partial<BookingOption> = {},
): BookingOption => ({ price, airline, seller: "Fixture", baggage: [], terms: [], handoffToken, ...over });

describe("online airline fare ranking", () => {
  it("keeps phone quotes and agencies out of online airline comparison", () => {
    const quotes = [quote(950, true, "second"), quote(400, false, "agency"), quote(510, true), quote(900, true, "first")];
    const groups = groupBookingOptions(quotes);
    expect(groups.online.map((o) => o.price)).toEqual([900, 950]);
    expect(groups.offline).toEqual([quotes[2]]);
    expect(groups.agencies).toEqual([quotes[1]]);
    expect(groups.lowestComparable).toBeUndefined();
    expect(groups.coverage).toMatchObject({ onlineFares: 2, airlineSellers: 1, baggageConfirmed: 0, termsConfirmed: 0, baggageComparable: false });
    expect(quotes[0].price).toBe(950);
  });

  it("labels a lowest fare only when every online option reports the same baggage policy", () => {
    const policy = ["1 free carry-on", "1st checked bag: 100"];
    const groups = groupBookingOptions([
      quote(950, true, "higher", { seller: "JetBlue", baggage: [...policy], terms: ["No refunds"] }),
      quote(900, true, "lower", { seller: "JetBlue", baggage: [...policy].reverse(), terms: ["Changes for a fee"] }),
    ]);
    expect(groups.lowestComparable?.price).toBe(900);
    expect(groups.coverage).toEqual({ onlineFares: 2, airlineSellers: 1, baggageConfirmed: 2, termsConfirmed: 2, baggageComparable: true });
  });

  it("refuses a cheapest claim when baggage policies differ or are missing", () => {
    const different = groupBookingOptions([
      quote(500, true, "basic", { baggage: ["1 free carry-on"] }),
      quote(550, true, "main", { baggage: ["1 free carry-on", "1 free checked bag"] }),
    ]);
    const missing = groupBookingOptions([
      quote(500, true, "known", { baggage: ["1 free carry-on"] }),
      quote(450, true, "unknown"),
    ]);
    expect(different.lowestComparable).toBeUndefined();
    expect(missing.lowestComparable).toBeUndefined();
    expect(different.coverage.baggageComparable).toBe(false);
    expect(missing.coverage.baggageConfirmed).toBe(1);
  });

  it("reports empty online coverage when only unlinked options exist", () => {
    expect(groupBookingOptions([quote(500, true), quote(450, false)]).online).toEqual([]);
    expect(groupBookingOptions([]).coverage.onlineFares).toBe(0);
  });
});
