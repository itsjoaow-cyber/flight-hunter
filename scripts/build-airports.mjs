// Regenerates src/data/airports.json from OurAirports (public domain) + src/data/metros.json.
// Usage: npm run airports:build            (downloads current OurAirports CSVs)
//        node scripts/build-airports.mjs <dir-with-airports.csv-countries.csv>   (offline)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = "https://davidmegginson.github.io/ourairports-data";
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

async function load(name) {
  const dir = process.argv[2];
  if (dir) return readFileSync(join(dir, name), "utf8");
  const res = await fetch(`${BASE}/${name}`);
  if (!res.ok) throw new Error(`Download failed: ${name} HTTP ${res.status}`);
  return res.text();
}

/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, newlines in quotes). */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const SIZE = { large_airport: 2, medium_airport: 1, small_airport: 0 };
// State/province suffix helps disambiguate (e.g. "Portland, OR" vs "Portland, ME").
const REGION_COUNTRIES = new Set(["US", "CA", "AU"]);

const airportsCsv = parseCsv(await load("airports.csv"));
const countries = new Map(parseCsv(await load("countries.csv")).map((c) => [c.code, c.name]));
const metrosSrc = JSON.parse(readFileSync(join(ROOT, "src/data/metros.json"), "utf8")).metros;

const allIata = new Set(airportsCsv.map((a) => a.iata_code).filter(Boolean));
const byCode = new Map();
for (const a of airportsCsv) {
  // Commercial passenger airports: has an IATA code and scheduled service; excludes heliports/seaplane bases/closed.
  if (!/^[A-Z]{3}$/.test(a.iata_code) || a.scheduled_service !== "yes" || !(a.type in SIZE)) continue;
  const prev = byCode.get(a.iata_code);
  if (prev && SIZE[prev.type] >= SIZE[a.type]) continue; // duplicate IATA code: keep the larger airport
  byCode.set(a.iata_code, a);
}

const warnings = [];
const metros = [];
const metroOf = new Map();
for (const m of metrosSrc) {
  if (allIata.has(m.code)) { warnings.push(`metro ${m.code} skipped: also an airport IATA code`); continue; }
  const members = m.airports.filter((c) => {
    if (byCode.has(c)) return true;
    warnings.push(`metro ${m.code}: ${c} dropped (no scheduled service in OurAirports)`);
    return false;
  });
  if (members.length < 2) { warnings.push(`metro ${m.code} skipped: fewer than 2 airports`); continue; }
  const country = countries.get(byCode.get(members[0]).iso_country) ?? byCode.get(members[0]).iso_country;
  metros.push([m.code, m.name, country, members]);
  for (const c of members) metroOf.set(c, m.code);
}

const city = (a) => (a.municipality || a.name).replace(/\s*\(.*\)\s*$/, "").trim();
const airports = [...byCode.values()]
  .map((a) => [
    a.iata_code,
    a.name,
    city(a),
    REGION_COUNTRIES.has(a.iso_country) ? a.iso_region.split("-")[1] ?? "" : "",
    countries.get(a.iso_country) ?? a.iso_country,
    SIZE[a.type],
    metroOf.get(a.iata_code) ?? "",
  ])
  .sort((x, y) => x[0].localeCompare(y[0]));

const out = {
  generated: new Date().toISOString().slice(0, 10),
  source: "OurAirports (https://ourairports.com/data/), public domain; metro areas curated in src/data/metros.json",
  fields: ["code", "name", "city", "region", "country", "size", "metro"],
  airports,
  metros,
};
writeFileSync(join(ROOT, "src/data/airports.json"), JSON.stringify(out));
console.log(`airports: ${airports.length}, metros: ${metros.length}`);
for (const w of warnings) console.warn("warn:", w);
