/** Airport + metro-area lookup and type-ahead ranking. Pure: used in the browser and on the server. */

export type AirportRow = [code: string, name: string, city: string, region: string, country: string, size: number, metro: string];
export type MetroRow = [code: string, name: string, country: string, airports: string[]];
export interface AirportData {
  generated: string;
  airports: AirportRow[];
  metros: MetroRow[];
}

export interface Place {
  kind: "airport" | "metro";
  code: string;
  name: string;
  city: string;
  region: string;
  country: string;
  /** Airport: metro code it belongs to. */
  metro?: string;
  /** Airport: metro display name, e.g. "New York" for EWR. */
  metroName?: string;
  /** Metro: member airport codes. */
  airports?: string[];
  size: number;
  /** True for a code that isn't in the dataset (e.g. from an old saved search). */
  unknown?: boolean;
}

export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

interface Entry {
  place: Place;
  name: string;
  words: string[];
  city: string;
  metroName: string;
  country: string;
}

export interface AirportIndex {
  get(code: string): Place | undefined;
  matchPublishedPlace(label: string): Place | undefined;
  /** Airports a code covers: a metro's members, or just the code itself. */
  area(code: string): string[];
  search(query: string, limit?: number): Place[];
  size: number;
}

export function createIndex(data: AirportData): AirportIndex {
  const byCode = new Map<string, Place>();
  const metroNames = new Map(data.metros.map((m) => [m[0], m[1]]));
  for (const [code, name, city, region, country, size, metro] of data.airports)
    byCode.set(code, { kind: "airport", code, name, city, region, country, size, metro: metro || undefined, metroName: metro ? metroNames.get(metro) : undefined });
  for (const [code, name, country, airports] of data.metros)
    byCode.set(code, { kind: "metro", code, name: `${name} — All airports`, city: name, region: "", country, airports, size: 3 });

  const entries: Entry[] = [...byCode.values()].map((place) => ({
    place,
    name: normalize(place.name),
    words: normalize(place.name).split(" "),
    city: normalize(place.city),
    metroName: place.kind === "metro" ? normalize(place.city) : normalize(place.metroName ?? ""),
    country: normalize(place.country),
  }));

  function score(e: Entry, q: string, qCode: string): number {
    const p = e.place;
    if (p.code === qCode) return 1000; // exact IATA code always wins
    if (p.kind === "metro") {
      if (byCode.get(qCode)?.metro === p.code) return 980;
      if (e.metroName === q) return 960;
      if (q.length >= 2 && e.metroName.startsWith(q)) return 940;
      return 0;
    }
    let s = 0;
    if (qCode.length < 3 && qCode.length >= 2 && p.code.startsWith(qCode)) s = 600;
    if (e.city === q) s = Math.max(s, 700);
    else if (e.city.startsWith(q)) s = Math.max(s, 650);
    if (e.metroName && e.metroName.startsWith(q)) s = Math.max(s, 645);
    if (e.name.startsWith(q) || (q.length >= 2 && e.words.some((w) => w.startsWith(q)))) s = Math.max(s, 500);
    else if (q.length >= 3 && e.name.includes(q)) s = Math.max(s, 300);
    // "Aruba" → AUA: an exact country name lists that country's airports (largest first), below any name match.
    if (q.length >= 4 && e.country === q) s = Math.max(s, 250);
    return s;
  }

  return {
    size: byCode.size,
    get: (code) => byCode.get(code.toUpperCase()),
    matchPublishedPlace(label) {
      const [name, ...qualifiers] = label.split(",").map(normalize);
      if (!name) return undefined;
      if (/^[A-Z]{3}$/.test(label)) return byCode.get(label);
      const matches = entries.filter(({ place, city, name: airportName }) =>
        (city === name || airportName === name) &&
        qualifiers.every((part) => [place.region, place.country].some((value) => normalize(value) === part)),
      ).map(({ place }) => place);
      const choices = matches.filter((place) => !matches.some((other) => place.metro === other.code));
      if (choices.length || qualifiers.length) return choices.length === 1 ? choices[0] : undefined;
      const inCountry = entries.filter(({ place }) => place.kind === "airport" && normalize(place.country) === name);
      return inCountry.length === 1 ? inCountry[0].place : undefined;
    },
    area(code) {
      const p = byCode.get(code.toUpperCase());
      return p?.kind === "metro" ? p.airports! : [code.toUpperCase()];
    },
    search(query, limit = 8) {
      const q = normalize(query);
      if (!q) return [];
      const qCode = q.replace(/ /g, "").toUpperCase();
      const ranked = entries
        .map((e) => ({ e, s: score(e, q, qCode) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s || b.e.place.size - a.e.place.size || a.e.place.name.localeCompare(b.e.place.name))
        .map((x) => x.e.place);
      // "All airports" first, immediately followed by its member airports.
      const out: Place[] = [];
      const seen = new Set<string>();
      for (const p of ranked) {
        if (seen.has(p.code)) continue;
        out.push(p);
        seen.add(p.code);
        if (p.kind === "metro")
          for (const c of p.airports!) {
            const a = byCode.get(c);
            if (a && !seen.has(c)) {
              out.push(a);
              seen.add(c);
            }
          }
      }
      const metro = out[0]?.kind === "metro" ? out[0] : undefined;
      return out.slice(0, Math.max(limit, metro ? metro.airports!.length + 1 : 0));
    },
  };
}

export function unknownPlace(code: string): Place {
  return { kind: "airport", code: code.toUpperCase(), name: code.toUpperCase(), city: "", region: "", country: "", size: 0, unknown: true };
}

/** "Newark, NJ, United States" */
export function placeLocation(p: Place): string {
  if (p.unknown) return "Not in our airport list";
  return [p.city, p.region, p.country].filter(Boolean).join(", ");
}
