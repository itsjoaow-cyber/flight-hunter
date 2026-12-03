import { describe, expect, it } from "vitest";
import { bestSaving, cellKey, describeShift, matrixCells, parseFlex, presetFlex, prioritize, type Observation } from "./date-matrix";

const o = (price: number, extra: Partial<Observation> = {}): Observation => ({ price, currency: "USD", dataKind: "live", priceCoverage: "fare_only", observedAt: "2027-01-01T00:00:00Z", ...extra });

describe("date matrix", () => {
  it("builds independent departure × return combinations and drops invalid ones", () => {
    const cells = matrixCells("2027-12-10", "2027-12-17", presetFlex(3, "both"), "2027-12-01");
    expect(cells).toHaveLength(49);
    expect(cells).toContainEqual({ depart: "2027-12-07", ret: "2027-12-20", dOff: -3, rOff: 3 });
    // Short trip: return must stay after departure; past departures are dropped.
    const short = matrixCells("2027-12-10", "2027-12-11", presetFlex(2, "both"), "2027-12-09");
    expect(short.every((c) => c.ret! > c.depart && c.depart >= "2027-12-09")).toBe(true);
    expect(short.some((c) => c.depart === "2027-12-08")).toBe(false);
  });

  it("supports asymmetric flexibility and one-way rows", () => {
    const cells = matrixCells("2027-12-10", "2027-12-17", { depEarlier: 2, depLater: 0, retEarlier: 0, retLater: 3 }, "2027-12-01");
    expect(cells).toHaveLength(12);
    expect(matrixCells("2027-12-10", undefined, presetFlex(1, "depart"), "2027-12-01").map((c) => c.depart)).toEqual(["2027-12-09", "2027-12-10", "2027-12-11"]);
  });

  it("prioritizes the smallest changes and never re-queues the original", () => {
    const order = prioritize(matrixCells("2027-12-10", "2027-12-17", presetFlex(2, "both"), "2027-12-01"));
    expect(order.some((c) => !c.dOff && !c.rOff)).toBe(false);
    expect(Math.abs(order[0].dOff) + Math.abs(order[0].rOff)).toBe(1);
    expect(order.at(-1)).toMatchObject({ dOff: 2, rOff: -2 });
  });

  it("only counts comparable observed prices as savings", () => {
    const cells = matrixCells("2027-12-10", "2027-12-17", presetFlex(1, "both"), "2027-12-01");
    const orig = cells.find((c) => !c.dOff && !c.rOff)!;
    const obs = {
      [cellKey(orig)]: o(500),
      "2027-12-09/2027-12-17": o(350),
      "2027-12-11/2027-12-18": o(200, { currency: "EUR" }), // other currency
      "2027-12-10/2027-12-18": o(100, { dataKind: "sample" }), // other data kind
      "2027-12-11/2027-12-17": o(0, { none: true }),
      "2027-12-09/2027-12-18": o(90, { sources: "duffel" }), // cheaper, but searched by a different set of sources
      "2027-12-10/2027-12-16": o(80, { priceCoverage: "all_in" }), // other price scope
      "2027-12-11/2027-12-16": o(70, { priceCoverage: undefined }), // legacy unknown scope
    };
    expect(bestSaving(cells, obs, orig)).toMatchObject({ amount: 150, percent: 30, cell: { dOff: -1, rOff: 0 } });
    expect(bestSaving(cells, { [cellKey(orig)]: o(500) }, orig)).toBeNull();
    expect(bestSaving(cells, { [cellKey(orig)]: o(500, { priceCoverage: undefined }), "2027-12-09/2027-12-17": o(100, { priceCoverage: undefined }) }, orig)).toBeNull();
  });

  it("describes shifts and parses ?flex", () => {
    expect(describeShift({ dOff: -2, rOff: 1, ret: "x" })).toBe("Leave 2 days earlier and return 1 day later");
    expect(parseFlex("3")).toEqual(presetFlex(3, "both"));
    expect(parseFlex("2,0,0,9")).toEqual({ depEarlier: 2, depLater: 0, retEarlier: 0, retLater: 7 });
    expect(parseFlex("")).toBeUndefined();
    expect(parseFlex("0")).toBeUndefined();
    expect(parseFlex("abc")).toBeUndefined();
  });
});
