import { describe, expect, it } from "vitest";
import data from "@/data/airports.json";
import { ALIASES, createIndex, editDistance, normalize, type AirportData } from "./index";

const idx = createIndex(data as unknown as AirportData);
const codes = (q: string, n = 8) => idx.search(q, n).map((p) => p.code);

describe("airport search", () => {
  it("finds airports by exact country name, below city and airport-name matches", () => {
    expect(codes("Aruba")).toEqual(["AUA"]);
    expect(codes("aruba")[0]).toBe("AUA");
    expect(codes("Brazil").length).toBeGreaterThan(0); // largest airports first
    expect(codes("Paris")[0]).toBe("PAR"); // city still wins
    expect(codes("Arub")).toEqual([]); // country needs the full name
  });

  it("puts an exact code match first", () => {
    expect(idx.search("EWR")[0]).toMatchObject({ code: "EWR", name: "Newark Liberty International Airport", city: "Newark", region: "NJ", country: "United States" });
    expect(codes("ewr").slice(0, 2)).toEqual(["EWR", "NYC"]);
    expect(codes("cdg").slice(0, 2)).toEqual(["CDG", "PAR"]);
    expect(codes("NYC")[0]).toBe("NYC");
  });

  it("New York: All airports first, then JFK, LGA and EWR (Newark is across the state line)", () => {
    const r = codes("New York");
    expect(r[0]).toBe("NYC");
    expect(idx.search("New York")[0].name).toBe("New York — All airports");
    expect(r.slice(1, 4).sort()).toEqual(["EWR", "JFK", "LGA"]);
  });

  it("Paris: PAR then CDG and ORY", () => {
    const r = codes("Paris");
    expect(r[0]).toBe("PAR");
    expect(r.slice(1, 3).sort()).toEqual(["CDG", "ORY"]);
  });

  it("matches without accents: Sao Paulo", () => {
    const r = codes("Sao Paulo");
    expect(r[0]).toBe("SAO");
    expect(r.slice(1, 4).sort()).toEqual(["CGH", "GRU", "VCP"]);
    expect(normalize("São Paulo")).toBe("sao paulo");
  });

  it("matches by airport name, city and partial code", () => {
    expect(codes("heathrow")).toContain("LHR");
    expect(codes("lisbon")[0]).toBe("LIS");
    expect(codes("JF")).toContain("JFK");
    expect(codes("")).toEqual([]);
  });

  it("expands metro areas and leaves airports alone", () => {
    expect(idx.area("NYC").sort()).toEqual(["EWR", "JFK", "LGA"]);
    expect(idx.area("JFK")).toEqual(["JFK"]);
    expect(idx.area("ZZZ")).toEqual(["ZZZ"]);
  });

  it("dataset invariants: metro codes never collide with airport codes; members exist", () => {
    const airportCodes = new Set(data.airports.map((a) => a[0] as string));
    for (const [code, , , members] of data.metros as AirportData["metros"]) {
      expect(airportCodes.has(code)).toBe(false);
      for (const m of members) expect(airportCodes.has(m)).toBe(true);
    }
    expect(data.airports.length).toBeGreaterThan(3000);
  });
});

describe("aliases and typos", () => {
  it("resolves nicknames and former names", () => {
    expect(codes("NY")[0]).toBe("NYC");
    expect(codes("LA")[0]).toBe("LAX");
    expect(codes("Vegas")[0]).toBe("LAS");
    expect(codes("Bombay")[0]).toBe("BOM");
    expect(codes("DC")[0]).toBe("WAS");
    expect(codes("the hague")[0]).toBe("RTM"); // a name match beats any nickname we might add
    for (const code of Object.values(ALIASES)) expect(idx.get(code), code).toBeDefined();
  });

  it("tolerates a typo only when nothing matches exactly", () => {
    expect(codes("Frankfrut")).toContain("FRA");
    expect(codes("Lisbn")[0]).toBe("LIS");
    expect(codes("Pariss")[0]).toBe("PAR");
    expect(codes("Lisbon")[0]).toBe("LIS");
    expect(codes("xqzw")).toEqual([]);
  });

  it("edit distance counts a transposition as one edit", () => {
    expect(editDistance("frankfrut", "frankfurt")).toBe(1);
    expect(editDistance("abc", "xyz", 1)).toBe(2);
  });
});
