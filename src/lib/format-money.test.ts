import { describe, expect, it } from "vitest";
import { formatMoney } from "./format";

describe("formatMoney", () => {
  it("never rounds a fractional fare", () => {
    expect(formatMoney(618.68, "USD")).toBe("$618.68");
    expect(formatMoney(1234.5, "USD")).toBe("$1,234.50");
  });
  it("shows whole amounts without cents", () => {
    expect(formatMoney(412, "USD")).toBe("$412");
  });
});
