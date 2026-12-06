import { describe, expect, it } from "vitest";
import { home } from "./desktop-home";

// Concept C desktop home contract (Figma 2:2, docs/design/CONCEPT-C-MASTER.md).
describe("Concept C desktop home", () => {
  it("only changes layout from xl (1280px), so phones and tablets keep the existing home", () => {
    const base = new Set(["grid", "gap-10", "contents"]);
    for (const [key, cls] of Object.entries(home))
      for (const c of cls.split(" ")) expect(base.has(c) || /^(xl|min-\[90rem\]):/.test(c), `${key}: ${c}`).toBe(true);
  });

  it("uses the frame's 440px search panel at 1440 and three columns under a title row", () => {
    expect(home.root).toContain("min-[90rem]:grid-cols-[27.5rem_minmax(0,1fr)_20.75rem]");
    expect(home.root).toContain("xl:grid-rows-[auto_auto_1fr]");
    expect(home.panel).toContain("xl:col-start-1");
    expect(home.centre).toContain("xl:col-start-2");
    expect(home.rail).toContain("xl:col-start-3");
    expect(home.title).toContain("xl:row-start-1");
  });

  it("keeps 40px page margins inside the viewport", () => {
    expect(home.root).toContain("xl:w-[min(85rem,calc(100vw-5rem))]");
    expect(home.root).toContain("xl:ml-[calc(50%-min(42.5rem,50vw-2.5rem))]");
  });
});
