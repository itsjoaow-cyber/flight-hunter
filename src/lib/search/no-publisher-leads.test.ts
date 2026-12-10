import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { parseSearch } from "./schema";

const SRC = join(process.cwd(), "src");
const PUBLISHER = new RegExp(["theflight", "deal"].join(""), "i");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("unlicensed publisher leads are gone (#145)", () => {
  // Tests may name the host to assert it is never requested; application code may not.
  it("no application source file references the unlicensed deal publisher", () => {
    const hits = files(SRC).filter((f) => !/\.test\.tsx?$/.test(f) && PUBLISHER.test(readFileSync(f, "utf8")));
    expect(hits.map((f) => relative(SRC, f))).toEqual([]);
  });

  it("the search page no longer reads lead/source params or renders a publisher link", () => {
    const page = readFileSync(join(SRC, "app/search/page.tsx"), "utf8");
    expect(page).not.toMatch(/published-lead|PublishedSource|raw\.lead|raw\.source|View the original post/);
  });

  it("lead and source params do not change the parsed search", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const base = { origin: "JFK", to: "LIS", depart: "2027-01-22", return: "2027-01-31" };
    const withLead = { ...base, lead: "New York – Lisbon. $412", source: "https://example.com/2026/12/01/post/" };
    expect(parseSearch(withLead, now)).toEqual(parseSearch(base, now));
  });
});
