import { describe, expect, it } from "vitest";
import { jumpTarget } from "./command-jump";

const doc = (ids: string[]) => ({ getElementById: (id: string) => (ids.includes(id) ? ({ id } as unknown as HTMLElement) : null) });

// The Concept C command search only moves focus into the one existing search form.
describe("command search jump target", () => {
  it("prefers the empty destination field", () => expect(jumpTarget(doc(["origin", "to-add"]))?.id).toBe("to-add"));
  it("uses the first chosen destination when the add field is gone", () => expect(jumpTarget(doc(["origin", "to-0"]))?.id).toBe("to-0"));
  it("falls back to the origin when Anywhere replaces the destination", () => expect(jumpTarget(doc(["origin", "to-any"]))?.id).toBe("origin"));
  it("does nothing without a search form", () => expect(jumpTarget(doc([]))).toBeNull());
});
