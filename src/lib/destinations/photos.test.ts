import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import data from "@/data/airports.json";
import catalog from "@/data/destination-photos.json";
import { photoFor, withPhotos } from "./photos";

describe("destination photos", () => {
  it("every airport in the dataset gets a photo", () => {
    for (const [code] of (data as unknown as { airports: [string][] }).airports) {
      const p = photoFor(code);
      expect(p.src, code).toMatch(/^(\/destinations\/[A-Z]{3}\.jpg|https:\/\/images\.unsplash\.com\/(flagged\/)?photo-[\w-]+\?)/);
      expect(p.photographer, code).toBeTruthy();
      expect(p.page, code).toMatch(/^https:\/\/unsplash\.com\/photos\//);
    }
  });

  it("prefers the city, then the metro's city photo, then state, country, global", () => {
    expect(photoFor("LIS")).toMatchObject({ src: "/destinations/LIS.jpg", scope: "city" });
    expect(photoFor("ORY")).toMatchObject({ src: "/destinations/CDG.jpg", scope: "city" }); // same city, local alias
    expect(photoFor("EWR").scope).toBe("city"); // via the NYC metro entry
    expect(photoFor("DSM").scope).toBe("region"); // Des Moines → Iowa
    expect(photoFor("ZZZ").scope).toBe("global"); // unknown code still gets a photo
    for (const [airport, src] of [["BVA", "/destinations/CDG.jpg"], ["SEN", "/destinations/LHR.jpg"], ["RKV", "/destinations/KEF.jpg"], ["VCP", "/destinations/GRU.jpg"]])
      expect(photoFor(airport).src, airport).toBe(src); // a metro's other airports share the city photo
    expect(photoFor("YTZ").scope).toBe("city"); // Toronto City → YYZ's catalog photo
  });

  it("catalog keys match the airport data, so no entry silently falls through to the fallback", () => {
    const d = data as unknown as { airports: [string, string, string, string, string][]; metros: [string][] };
    const codes = new Set([...d.airports.map((a) => a[0]), ...d.metros.map((m) => m[0])]);
    const countries = new Set(d.airports.map((a) => a[4]));
    const regions = new Set(d.airports.filter((a) => a[3]).map((a) => `${a[4]}:${a[3]}`));
    for (const k of Object.keys(catalog.city)) expect(codes.has(k), k).toBe(true);
    for (const k of Object.keys(catalog.country)) expect(countries.has(k), k).toBe(true);
    for (const k of Object.keys(catalog.region)) expect(regions.has(k), k).toBe(true);
    const ids = Object.entries(catalog.country).map(([, e]) => (e as string[])[2]);
    expect(new Set(ids).size, "two countries share one photo").toBe(ids.length);
  });

  it("only counts a country photo when that country has one", () => {
    const scopes = new Set((data as unknown as { airports: [string][] }).airports.map(([c]) => photoFor(c).scope));
    expect(scopes.has("country")).toBe(true);
  });

  it("attaches photos to leads on the server", () => {
    expect(withPhotos([{ destination: "LIS" }])[0].photo.src).toBe("/destinations/LIS.jpg");
  });
});
