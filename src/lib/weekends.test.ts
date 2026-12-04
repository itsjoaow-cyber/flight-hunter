import { describe, expect, it } from "vitest";
import { parseSearch } from "@/lib/search/schema";
import { huntParams, planWeekends, tripOptions, usFederalHolidays } from "./weekends";

const dates = (y: number) => Object.fromEntries(usFederalHolidays(y).map((h) => [h.name, h.date]));

describe("usFederalHolidays", () => {
  it("computes 2026 observed days off", () => {
    expect(dates(2026)).toEqual({
      "New Year's Day": "2026-01-01",
      "Martin Luther King Jr. Day": "2026-01-19",
      "Presidents' Day": "2026-02-16",
      "Memorial Day": "2026-05-25",
      Juneteenth: "2026-06-19",
      "Independence Day": "2026-07-03", // July 4 is a Saturday
      "Labor Day": "2026-09-07",
      "Columbus Day / Indigenous Peoples' Day": "2026-10-12",
      "Veterans Day": "2026-11-11",
      Thanksgiving: "2026-11-26",
      "Christmas Day": "2026-12-25",
    });
    expect(usFederalHolidays(2026).find((h) => h.name === "Independence Day")?.observed).toBe(true);
    expect(usFederalHolidays(2026).find((h) => h.name === "Christmas Day")?.observed).toBe(false);
  });

  it("shifts Saturday holidays to Friday and Sunday holidays to Monday", () => {
    const d = dates(2027);
    expect(d.Juneteenth).toBe("2027-06-18"); // Saturday
    expect(d["Independence Day"]).toBe("2027-07-05"); // Sunday
    expect(d["Christmas Day"]).toBe("2027-12-24"); // Saturday
    expect(dates(2028)["New Year's Day"]).toBe("2027-12-31"); // Jan 1 2028 is a Saturday
    expect(d["Memorial Day"]).toBe("2027-05-31");
    expect(d.Thanksgiving).toBe("2027-11-25");
  });
});

describe("tripOptions", () => {
  const holidays = new Set(usFederalHolidays(2027).map((h) => h.date));

  it("gives a Monday holiday a zero-weekday Sat–Mon trip, then longer bridged ones", () => {
    const opts = tripOptions("2027-05-31", holidays, { earliest: "2027-01-01" });
    expect(opts.map((o) => [o.depart, o.return, o.weekdaysOff.length])).toEqual([
      ["2027-05-29", "2027-05-31", 0],
      ["2027-05-28", "2027-05-31", 1],
      ["2027-05-27", "2027-05-31", 2],
    ]);
    expect(opts[0]).toMatchObject({ nights: 2, daysAway: 3 });
  });

  it("bridges Thanksgiving with Friday and never offers a zero-night trip", () => {
    const opts = tripOptions("2027-11-25", holidays, { earliest: "2027-01-01" });
    expect(opts[0]).toMatchObject({ depart: "2027-11-25", return: "2027-11-28", weekdaysOff: ["2027-11-26"], nights: 3 });
    expect(opts.every((o) => o.nights >= 1)).toBe(true);
  });

  it("counts travel days as weekdays off and each option adds days away", () => {
    const opts = tripOptions("2027-11-11", holidays, { earliest: "2027-01-01" }); // Thursday
    for (let i = 1; i < opts.length; i++) expect(opts[i].daysAway).toBeGreaterThan(opts[i - 1].daysAway);
    for (const o of opts) expect(o.weekdaysOff.length).toBeLessThanOrEqual(2);
    expect(opts[0].weekdaysOff).toEqual(["2027-11-12"]);
  });

  it("never departs before the earliest allowed day", () => {
    const opts = tripOptions("2027-05-31", holidays, { earliest: "2027-05-30" });
    expect(opts.every((o) => o.depart >= "2027-05-30")).toBe(true);
    expect(opts[0]).toMatchObject({ depart: "2027-05-30", return: "2027-05-31", weekdaysOff: [] });
  });
});

describe("planWeekends", () => {
  const now = new Date("2026-12-04T15:00:00Z"); // a Friday

  it("starts tomorrow and lists holidays and ordinary weekends in date order", () => {
    const plans = planWeekends(now, { horizonDays: 60, weekends: 3 });
    expect(plans.every((p) => p.options.every((o) => o.depart >= "2026-12-05"))).toBe(true);
    expect(plans.map((p) => p.anchor)).toEqual([...plans.map((p) => p.anchor)].sort());
    const titles = plans.filter((p) => p.kind === "holiday").map((p) => p.title);
    expect(titles).toEqual(["Christmas Day", "New Year's Day", "Martin Luther King Jr. Day"]);
    expect(plans.filter((p) => p.kind === "weekend")).toHaveLength(3);
  });

  it("offers an ordinary weekend as Sat–Sun or Fri–Sun with one weekday off", () => {
    const w = planWeekends(now, { horizonDays: 30, weekends: 1 }).find((p) => p.kind === "weekend")!;
    expect(w.anchor).toBe("2026-12-05");
    // Friday Dec 4 is today, so the Friday option starts the next weekend rather than in the past.
    expect(w.options.map((o) => [o.depart, o.return])).toEqual([["2026-12-05", "2026-12-06"], ["2026-12-05", "2026-12-07"]]);
  });

  it("does not list an ordinary weekend that touches a holiday", () => {
    const plans = planWeekends(now, { horizonDays: 60, weekends: 10 });
    expect(plans.some((p) => p.kind === "weekend" && p.anchor === "2026-12-26")).toBe(false);
    expect(plans.some((p) => p.kind === "weekend" && p.anchor === "2027-01-16")).toBe(false);
  });
});

describe("huntParams", () => {
  it("produces a valid exact-date anywhere search", () => {
    const now = new Date("2026-12-04T15:00:00Z");
    const w = planWeekends(now, { horizonDays: 60 }).find((p) => p.kind === "holiday")!.options[0];
    const p = huntParams("JFK", w, { adults: 2, currency: "EUR" });
    const parsed = parseSearch(Object.fromEntries(p), now);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value).toMatchObject({ origin: "JFK", destinations: ["ANY"], dateMode: "exact", departDate: w.depart, returnDate: w.return, adults: 2, currency: "EUR" });
  });
});
