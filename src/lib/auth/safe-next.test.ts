import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it("keeps ordinary in-app paths with their query", () => {
    expect(safeNext("/search?origin=NYC&to=PAR&dateMode=exact")).toBe("/search?origin=NYC&to=PAR&dateMode=exact");
    expect(safeNext("/saved")).toBe("/saved");
    expect(safeNext("/groups/join?code=AB12#x")).toBe("/groups/join?code=AB12#x");
  });

  it("rejects anything that can leave the site", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "/\\/evil.com", "/\t/evil.com", "/\n/evil.com", "/%5Cevil.com", "/%2F%2Fevil.com", "https://evil.com", "evil.com", "javascript:alert(1)", "/.//evil.com", "/a/..//evil.com", "/..//evil.com", "", " /x", "/" + "a".repeat(3000)])
      expect(safeNext(bad), JSON.stringify(bad)).toBe("/");
    expect(safeNext(undefined)).toBe("/");
    expect(safeNext(null)).toBe("/");
    expect(safeNext(["/saved"])).toBe("/");
  });
});
