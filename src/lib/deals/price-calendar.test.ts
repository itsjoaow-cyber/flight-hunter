import { describe, expect, it } from "vitest";
import { cellKey, matrixCells, presetFlex, type Observation } from "./date-matrix";
import { calendarMonth, calendarMonths, moveMonth, type CalendarDay } from "./price-calendar";

const o = (price: number, extra: Partial<Observation> = {}): Observation => ({
  price,
  currency: "USD",
  dataKind: "live",
  priceCoverage: "all_in",
  observedAt: "2027-01-01T00:00:00Z",
  sources: "duffel,serpapi",
  ...extra,
});

const today = "2027-01-02";
const depart = "2027-01-22";
const ret = "2027-01-31";
const cells = matrixCells(depart, ret, presetFlex(7, "both"), today);
const day = (m: ReturnType<typeof calendarMonth>, date: string) => m.weeks.flat().find((d) => d.date === date) as CalendarDay;

describe("price calendar", () => {
  it("builds Monday-first weeks padded with blanks", () => {
    const m = calendarMonth("2027-01-01", { depart, ret, today, cells, obs: {} });
    expect(m.month).toBe("2027-01-01");
    // 1 Jan 2027 is a Friday: four leading blanks.
    expect(m.weeks[0].slice(0, 4).every((d) => d.state === "blank")).toBe(true);
    expect(m.weeks[0][4].date).toBe("2027-01-01");
    expect(m.weeks.every((w) => w.length === 7)).toBe(true);
    expect(m.weeks.flat().filter((d) => d.date).length).toBe(31);
  });

  it("never fills in prices: days without an observation are unchecked, outside the window inert", () => {
    const m = calendarMonth("2027-01-01", { depart, ret, today, cells, obs: {} });
    expect(day(m, "2027-01-20").state).toBe("unchecked"); // inside ±7
    expect(day(m, "2027-01-10").state).toBe("inert"); // outside the window
    expect(day(m, "2027-01-01").state).toBe("inert"); // past
    expect(m.weeks.flat().some((d) => d.obs)).toBe(false);
  });

  it("shows the cheapest observed return per departure day and links to that pair", () => {
    const obs = {
      [cellKey({ depart, ret })]: o(498),
      [cellKey({ depart: "2027-01-19", ret: "2027-01-28" })]: o(433),
      [cellKey({ depart: "2027-01-19", ret: "2027-01-30" })]: o(412),
      [cellKey({ depart: "2027-01-20", ret: "2027-01-29" })]: o(0, { none: true }),
    };
    const m = calendarMonth("2027-01-01", { depart, ret, today, cells, obs });
    const d19 = day(m, "2027-01-19");
    expect(d19.state).toBe("priced");
    expect(d19.obs?.price).toBe(412);
    expect(d19.cell).toEqual({ depart: "2027-01-19", ret: "2027-01-30" });
    expect(d19.lowest).toBe(true);
    expect(day(m, "2027-01-20").state).toBe("none");
    expect(day(m, depart).lowest).toBe(false);
  });

  it("only marks the lowest among prices comparable with the original trip", () => {
    const obs = {
      [cellKey({ depart, ret })]: o(498),
      [cellKey({ depart: "2027-01-18", ret: "2027-01-28" })]: o(300, { sources: "duffel" }), // different sources
      [cellKey({ depart: "2027-01-17", ret: "2027-01-28" })]: o(250, { priceCoverage: "fare_only" }), // different scope
      [cellKey({ depart: "2027-01-16", ret: "2027-01-28" })]: o(200, { dataKind: "cached" }), // different kind
      [cellKey({ depart: "2027-01-21", ret: "2027-01-31" })]: o(470),
    };
    const m = calendarMonth("2027-01-01", { depart, ret, today, cells, obs });
    for (const d of ["2027-01-18", "2027-01-17", "2027-01-16"]) {
      expect(day(m, d).state).toBe("priced");
      expect(day(m, d).comparable).toBe(false);
      expect(day(m, d).lowest).toBe(false);
    }
    expect(day(m, "2027-01-21").lowest).toBe(true);
  });

  it("prefers a comparable price over a cheaper non-comparable one on the same day", () => {
    const obs = {
      [cellKey({ depart, ret })]: o(498),
      [cellKey({ depart: "2027-01-19", ret: "2027-01-28" })]: o(300, { currency: "EUR" }),
      [cellKey({ depart: "2027-01-19", ret: "2027-01-29" })]: o(450),
    };
    const d = day(calendarMonth("2027-01-01", { depart, ret, today, cells, obs }), "2027-01-19");
    expect(d.obs?.price).toBe(450);
    expect(d.comparable).toBe(true);
  });

  it("gives no lowest marker when the original trip's price scope is unknown", () => {
    const obs = {
      [cellKey({ depart, ret })]: o(498, { priceCoverage: undefined }),
      [cellKey({ depart: "2027-01-19", ret: "2027-01-29" })]: o(450),
    };
    const m = calendarMonth("2027-01-01", { depart, ret, today, cells, obs });
    expect(m.weeks.flat().some((d) => d.lowest)).toBe(false);
  });

  it("marks the traveller's dates and the nights in between", () => {
    const m = calendarMonth("2027-01-01", { depart, ret, today, cells, obs: {} });
    expect(day(m, depart).yours).toBe("depart");
    expect(day(m, "2027-01-25").yours).toBe("between");
    expect(day(m, ret).yours).toBe("return");
    expect(day(m, "2027-01-21").yours).toBeNull();
  });

  it("handles one-way trips", () => {
    const oneWay = matrixCells(depart, undefined, presetFlex(3, "depart"), today);
    const obs = { [cellKey({ depart })]: o(220), [cellKey({ depart: "2027-01-23" })]: o(199) };
    const m = calendarMonth("2027-01-01", { depart, today, cells: oneWay, obs });
    expect(day(m, "2027-01-23").lowest).toBe(true);
    expect(day(m, "2027-01-23").cell).toEqual({ depart: "2027-01-23", ret: undefined });
    expect(day(m, "2027-01-24").yours).toBeNull();
  });

  it("lists the months the window spans and moves between months", () => {
    const edge = matrixCells("2027-01-29", "2027-02-05", presetFlex(7, "both"), today);
    expect(calendarMonths(edge)).toEqual(["2027-01-01", "2027-02-01"]);
    expect(moveMonth("2027-01-01", 1)).toBe("2027-02-01");
    expect(moveMonth("2027-12-01", 1)).toBe("2028-01-01");
    expect(moveMonth("2027-03-01", -1)).toBe("2027-02-01");
  });
});
