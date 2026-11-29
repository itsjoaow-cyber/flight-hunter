# Airport data and metro areas

## Source and license
- **Airports:** [OurAirports](https://ourairports.com/data/) (`airports.csv`, `countries.csv`), released into the **public domain**. It's actively maintained (updated nightly from community edits). No attribution is required, but we credit it here and in the generated file's `source` field.
- **Metro areas:** `src/data/metros.json`, curated in this repo (factual IATA metropolitan-area codes). It's checked against Duffel's `/air/cities` with `npm run airports:check-duffel`. Duffel's data is only used for that check and is not redistributed.

## What's included
`scripts/build-airports.mjs` keeps airports that have **an IATA code and `scheduled_service = yes`** and are a large, medium or small airport. Heliports, seaplane bases and closed airports are excluded. Result: about 4,000 commercial passenger airports (generated 2026-11-29: 4,008 airports, 23 metros).

Generated file: `src/data/airports.json`, compact rows `[code, name, city, region, country, size, metro]`.
- `city` is OurAirports `municipality` with any parenthetical removed ("Paris (Roissy-en-France…)" becomes "Paris").
- `region` (state/province) is only filled in for US, CA and AU, e.g. "Newark, NJ".
- It's served statically at `/api/airports` (prerendered at build, ~80 KB gzipped). The picker downloads it once and searches locally, so typing never makes network calls and never triggers a fare request.

## Metro-area rules
1. A metro code must **not** be any airport's IATA code (the build skips it otherwise). This is why Istanbul (IST), Shanghai (SHA), Dallas (DFW), Houston (HOU), Dubai (DXB), Bangkok (BKK) and Melbourne (MEL) have no "All airports" option yet: in a URL, `IST` alone couldn't tell "Istanbul Airport" apart from "all Istanbul airports". Their individual airports are all searchable.
2. Member airports must have scheduled service (the build drops them otherwise; e.g. Belo Horizonte was dropped because PLU has no scheduled service).
3. Member airports must be inside Duffel's city definition, otherwise a metro search could never return them. Duffel's definition is sometimes wider (NYC also includes SWF; PAR includes BVA, POX and others). We only show and keep the airports we list, and anything else is hidden with a notice.

Newark (EWR, New Jersey) is part of NYC: it's in the IATA NYC metro and in Duffel's NYC city.

## How fare searches use metros
| Provider | Metro code (NYC) | Single airport (JFK) | Verified |
|---|---|---|---|
| Duffel | Sent as-is in one offer request; Duffel returns offers from several airports | Sent as-is. **Duffel may still treat it as a city** (e.g. `LAX` = LAX, ONT, VNY, WHP), so results are filtered back to exactly the chosen airport | Yes, in sandbox, 2026-11-29 |
| Travelpayouts | City codes are its native unit; actual airports come from `origin_airport`/`destination_airport` | Same; rows that don't name actual airports are dropped | No (no token) |
| Demo | Expanded to member airports | That airport only | Unit tests |

`runSearch` applies the airport filter to every provider's results (outbound and return legs) and removes duplicate offers by ID. Each card shows the actual airports flown, and adds "Return X → Y" when the return leg uses different airports.

## Updating
```bash
npm run airports:build          # downloads current OurAirports CSVs, regenerates src/data/airports.json
npm run airports:check-duffel   # optional: verifies metros against Duffel (reads the token from .env.local; sandbox is fine)
npm test                        # airport ranking + dataset invariants
```
Review the build warnings (dropped airports or metros) and the diff of `src/data/airports.json` before committing. To add a metro, edit `src/data/metros.json` and re-run both scripts.
