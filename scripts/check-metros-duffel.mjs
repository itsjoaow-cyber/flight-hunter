// Cross-checks src/data/airports.json metro areas against Duffel's /air/cities (read-only).
// Every airport we list under a metro must be inside Duffel's city definition, otherwise a
// metro-code search could never return it. Usage: npm run airports:check-duffel
// Reads DUFFEL_ACCESS_TOKEN from the environment or .env.local; never prints it.
import { existsSync, readFileSync } from "node:fs";

let token = process.env.DUFFEL_ACCESS_TOKEN;
if (!token && existsSync(".env.local")) token = /^DUFFEL_ACCESS_TOKEN=(.+)$/m.exec(readFileSync(".env.local", "utf8"))?.[1]?.trim();
if (!token) {
  console.error("DUFFEL_ACCESS_TOKEN not set (env or .env.local)");
  process.exit(2);
}
const headers = { Authorization: `Bearer ${token}`, "Duffel-Version": "v2", Accept: "application/json" };
const cities = new Map();
let after;
do {
  const res = await fetch(`https://api.duffel.com/air/cities?limit=200${after ? `&after=${after}` : ""}`, { headers });
  const body = await res.json();
  if (!res.ok) throw new Error(`Duffel HTTP ${res.status}`);
  for (const c of body.data) cities.set(c.iata_code, new Set((c.airports ?? []).map((a) => a.iata_code)));
  after = body.meta?.after;
} while (after);

const { metros } = JSON.parse(readFileSync("src/data/airports.json", "utf8"));
let problems = 0;
for (const [code, name, , members] of metros) {
  const duffel = cities.get(code);
  if (!duffel) {
    console.log(`FAIL ${code} ${name}: not a Duffel city`);
    problems++;
    continue;
  }
  const missing = members.filter((m) => !duffel.has(m));
  if (missing.length) problems++;
  console.log(`${missing.length ? "FAIL" : "ok  "} ${code} ${name}: [${members.join(",")}]${missing.length ? ` not in Duffel: ${missing.join(",")}` : ""}`);
}
console.log(problems ? `${problems} metro(s) need attention` : "All metros consistent with Duffel");
process.exit(problems ? 1 : 0);
