import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import data from "@/data/airports.json";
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
  });

  it("only counts a country photo when that country has one", () => {
    const scopes = new Set((data as unknown as { airports: [string][] }).airports.map(([c]) => photoFor(c).scope));
    expect(scopes.has("country")).toBe(true);
  });

  it("attaches photos to leads on the server", () => {
    expect(withPhotos([{ destination: "LIS" }])[0].photo.src).toBe("/destinations/LIS.jpg");
  });
});
