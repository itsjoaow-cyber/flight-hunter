import { describe, expect, it } from "vitest";
import type { Deal } from "@/lib/types";
import { airportComparison, priceCalendar } from "./insights";

const d = (departDate: string, priceTotal: number, origin = "JFK", destination = "AUA") => ({ id: `${origin}${departDate}${priceTotal}`, departDate, priceTotal, origin, destination }) as Deal;

describe("priceCalendar", () => {
  it("keeps the cheapest fare per day and bands days into thirds", () => {
    const days = priceCalendar([d("2027-03-05", 700), d("2027-03-05", 640), d("2027-03-06", 500), d("2027-03-08", 900)]);
    expect(days.map((x) => [x.date, x.deal.priceTotal, x.band])).toEqual([
      ["2027-03-05", 640, "mid"],
      ["2027-03-06", 500, "low"],
      ["2027-03-08", 900, "high"],
    ]);
  });

  it("does not grade prices when fewer than three days were returned", () => {
    expect(priceCalendar([d("2027-03-05", 700), d("2027-03-06", 900)]).map((x) => x.band)).toEqual(["none", "none"]);
  });
});

describe("airportComparison", () => {
  it("ranks airport pairs by their cheapest fare and reports the gap", () => {
    const rows = airportComparison([d("2027-03-05", 640), d("2027-03-05", 610, "EWR"), d("2027-03-05", 700, "LGA"), d("2027-03-06", 600, "JFK")]);
    expect(rows.map((r) => [r.route, r.deal.priceTotal, r.diff])).toEqual([
      ["JFK-AUA", 600, 0],
      ["EWR-AUA", 610, 10],
      ["LGA-AUA", 700, 100],
    ]);
  });
});
