import { describe, expect, it } from "vitest";
import { DESKTOP_SHELL_QUERY } from "./search-panel";
import { shell } from "./search-shell";
import { btn } from "./ui";

// Concept C desktop shell contract (docs/design/concept-c.md, "Desktop shell").
describe("Concept C desktop shell", () => {
  it("starts three panels at xl (1280px), the same breakpoint the search panel opens at", () => {
    expect(DESKTOP_SHELL_QUERY).toBe("(min-width: 80rem)");
    expect(shell.root).toContain("xl:grid-cols-[20rem_minmax(0,1fr)_20rem]");
    expect(shell.panel).toContain("xl:col-start-1");
    expect(shell.main).toContain("xl:col-start-2");
    expect(shell.rail).toContain("xl:col-start-3");
  });

  it("keeps phones on the single-column layout: the rail is not rendered below lg", () => {
    expect(shell.rail.split(" ")).toEqual(expect.arrayContaining(["hidden", "lg:grid"]));
    for (const cls of [shell.root, shell.title, shell.panel, shell.meta, shell.main])
      expect(cls.split(" ").filter((c) => /^(sm|md):/.test(c))).toEqual([]);
  });

  it("keeps the widened shell inside the viewport", () => {
    expect(shell.root).toContain("xl:w-[min(90rem,calc(100vw-3rem))]");
    expect(shell.root).toContain("xl:ml-[calc(50%-min(45rem,50vw-1.5rem))]");
  });

  it("uses the white Concept C CTA pill for the primary action", () => {
    expect(btn.primary).toContain("bg-cta");
    expect(btn.primary).toContain("text-on-cta");
    expect(btn.primary).toContain("min-h-11");
  });
});
