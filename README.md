# Flight Hunter

Flight-deal discovery for friends who travel a lot. Search exact or flexible dates (or "anywhere"), see exactly where each fare comes from and how fresh it is, shortlist fares privately or in a shared group, and vote together.

Flight Hunter **does not sell or book flights**. Every fare links out to an external site where the final price is confirmed.

## Quick start (demo mode, no credentials)

```bash
npm install
npm run dev        # http://localhost:3000
```

With no environment variables the app runs in **demo mode**:
- Sign in as one of three demo personas (Ana owns the "Lisbon crew" group, Ben is a member, Cleo has no groups). Sign out and switch personas to see that private data stays private and only members see group data.
- Searches return generated **sample** fares, labelled "Sample data, not a real fare" everywhere.
- Data lives in server memory and resets on restart.

### Walkthrough: your first demo fare (EWR → CDG)
1. Open http://localhost:3000 and click **Sign in** (top right). On the **Sign in** page, choose **Ana (demo)**. You land back on the home page.
2. **From:** type `EWR` and pick the option with the **EWR** code (Newark Liberty International). Pick the airport itself, not the "All airports" metro option below it.
3. **To:** type `CDG` and pick the option with the **CDG** code (Charles de Gaulle).
4. Keep **Exact dates** selected. Click **Departure** and choose any future day in the calendar (past days can't be picked), then choose a **Return** day. To fly one way instead, tick **One-way** before you pick the date.
5. Leave **Travellers** and **Cabin** as they are (budget, market and currency stay folded under **More options**), then click **Search flights**.
6. The results page opens with the heading **Newark → Paris, France** and a **Sample data.** notice above the fares, and every fare card shows the red badge **Sample data, not a real fare**. That badge means you've reached a demo fare. No provider credentials are used, and nothing can be bought: the card's link only opens a Google Flights search (**Search real fares on Google Flights**).

## Stack
Next.js 16 (App Router, server actions, `src/proxy.ts`), TypeScript, Tailwind CSS v4 (Turbopack loader), Supabase (Auth + Postgres + RLS), Zod, Vitest 3.

```
src/app/            routes + server actions (actions.ts)
src/components/     UI
src/lib/providers/  flight-data adapters behind FlightProvider (SerpApi, Duffel, Travelpayouts, demo)
src/lib/store/      DataStore interface, policy.ts (authz rules), MemoryStore, SupabaseStore
src/lib/search/     input validation (shared by client and server)
src/lib/airports/   airport + metro index and type-ahead ranking (shared by client and server)
src/data/           airports.json (generated from OurAirports, public domain) + metros.json (curated)
src/lib/deals/      notable-fare logic
supabase/           migrations + pgTAP RLS tests
```

## Environment
Copy `.env.example` to `.env.local`. All variables are optional.

| Variable | Purpose |
|---|---|
| `APP_SECRET` | HMAC secret for demo sessions and signed search results. **Set in production.** |
| `NEXT_PUBLIC_SITE_URL` | Public origin for magic-link redirects |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `..._ANON_KEY`) | Turns on real auth + database (disables demo mode) |
| `SERPAPI_API_KEY` | Live Google Flights results and exact airline-direct booking checks (server-only; quota-capped) |
| `DUFFEL_ACCESS_TOKEN` | Live or sandbox airline offers (server-only) |
| `TRAVELPAYOUTS_TOKEN`, `TRAVELPAYOUTS_MARKER` | Cached fare data + affiliate attribution (server-only) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only (never `NEXT_PUBLIC_`). Shares rate limits (`src/lib/rate-limit.ts`) and provider budgets (`src/lib/usage/ledger.ts`) across server instances. Without it both are per instance. |
| `<PROVIDER>_DAILY_BUDGET`, `<PROVIDER>_MONTHLY_BUDGET` | Real outbound requests per UTC day/month, e.g. `SERPAPI_DAILY_BUDGET` (SerpApi defaults to 20/230). Reliability PRs in #131 add Duffel/Travelpayouts defaults, plus `SEARCH_VISITOR_DAILY_LIMIT`, `SEARCH_SITE_HOURLY_LIMIT` and `PROVIDER_AUTH_PAUSE_MINUTES`; see `.env.example` once merged. |
| `HEALTH_TOKEN` | (After #134 merges.) 32+ random characters. Enables the detailed view of `GET /api/health` (see below). Unset or shorter: detail is off. |

When any real provider is configured, demo fares are no longer used.

**Build-time vs runtime:** `NEXT_PUBLIC_*` values are inlined into the JavaScript bundle when `next build` runs and are frozen after that (`node_modules/next/dist/docs/01-app/02-guides/environment-variables.md`). `next.config.ts` also reads `NEXT_PUBLIC_SUPABASE_URL` at build time for the CSP `connect-src`. Set the same values in the build environment and the runtime environment, and rebuild after changing any of them.

**Health check (after #134 merges):** `GET /api/health` returns only `{ "status": "ok" | "degraded" | "unavailable" }` (HTTP 200, or 503 when unavailable), computed from configuration with no database or provider call. With `Authorization: Bearer <HEALTH_TOKEN>` it adds fixed-string checks and budget use in percent. It never calls flight providers. See [docs/RUNBOOK.md](docs/RUNBOOK.md).

## Supabase setup
1. Create a project at supabase.com (the free tier is fine).
2. Apply **all** migrations, in order: `supabase link --project-ref <ref>` then `supabase db push`. They are:
   `20261129000000_init.sql`, `20261201000000_provider_usage.sql`, `20261201000001_price_tracking.sql`, `20261203000002_price_coverage.sql`, `20261204000000_rate_limits.sql`, `20261204000001_provider_budget.sql`, `20261207000000_discovery.sql`.
   If you use the SQL editor instead, run every file in that order; applying only `init.sql` leaves the usage ledger, price tracking, shared rate limits, budgets and discovery storage without their tables.
3. Auth → URL configuration: add `<your origin>/auth/callback` to the redirect URLs. Email magic links are used (no passwords).
4. Set the two `NEXT_PUBLIC_SUPABASE_*` variables. For a deployed site also set `SUPABASE_SERVICE_ROLE_KEY` **on the server only** (host environment variables, never `NEXT_PUBLIC_`, never in the repo): the shared rate limits and provider budgets use it. Without it they work per instance and reset on restart.
5. Optional: `supabase test db` runs the pgTAP tests in `supabase/tests/` (needs Docker). They pass in #136's workflow (run 47712209004, 40/40) and run weekly once #136 merges.

## Flight-data providers: what's real

| Provider | What you get | Access & cost (checked Nov 2026; confirm before relying on it) | Limits |
|---|---|---|---|
| **SerpApi / Google Flights** | Live flight results plus fresh airline-seller booking options and itinerary-specific Google handoff | API key with monthly quota; owner-approved exception to the repository's official-API-only rule | Specific destinations only; at most 2 discovery requests per search; airline checkout is shown only after exact itinerary/party/cabin/currency recheck and expires after 2 minutes |
| **Duffel** | Live, bookable airline offers (NDC/GDS aggregator for travel sellers) | Self-serve signup. Test mode is free (`duffel_test_…` token, fake "Duffel Airways" data, labelled *Sandbox*). Live mode requires account activation; Duffel charges per booked order and may charge for high search-to-book ratios: see duffel.com/pricing | No "anywhere"; flexible windows are sampled (max 6 offer requests per search); prices in the airline's currency (no conversion) |
| **Travelpayouts** (Aviasales Data API) | Cached prices other travellers found recently; supports "anywhere" | Free affiliate signup; you earn commission via the marker | Economy only, per-adult price (multi-adult totals shown as **estimates**), not a live quote, labelled *Cached* |
| Demo | Generated sample data | n/a | Never presented as real |

**Amadeus Self-Service is not used:** Amadeus shut down its Self-Service API portal on 17 July 2026. Enterprise access is by request only.

Duffel and Travelpayouts follow their public documentation but still require credentialed production verification. SerpApi has been exercised with a live Google Flights result and airline-direct handoff; repeat a fresh live checkout verification before merge (see HANDOFF.md).

Booking actions are intentionally strict: only SerpApi airline-seller options with a validated itinerary-specific handoff are offered as airline checkout. Duffel is refreshed as an exact supplier offer but is not exposed as airline-direct checkout without a seller-confirmed airline handoff. Travelpayouts remains cached discovery and links to Aviasales, never to a verified airline checkout.

The currency selector offers 14 Google Travel-supported display currencies. Currency does not change the point of sale; the separate market selector does that for sources that support it. Flight Hunter does not convert or compare amounts across currencies.

**"Notable" fares:** a fare is flagged only when it is at least 15% below the median of 5 or more comparable fares *in the same search* (same route, trip type, cabin, currency and data kind). There is no historical-price claim, and the UI says so. With too little data, no claim is made.

## Airport search
"From" and each destination use an airport picker. It searches by IATA code, airport name, city or metro area, ignoring accents. For multi-airport cities it shows a "City — All airports" option (e.g. NYC = JFK, LGA, EWR). Data comes from OurAirports (public domain) plus a curated metro list, and the dataset is searched in the browser, so typing never sends a request. Results always show the actual airports flown: providers that widen a code (Duffel treats LAX as a city) are filtered back to exactly what you picked. Source, license, metro rules, provider behaviour and the update process: [docs/airports.md](docs/airports.md).

## Security model
- **Authentication:** Supabase email magic links (PKCE), verified server-side with `auth.getUser()` on every request. In demo mode, an HMAC-signed httpOnly cookie identifies the persona.
- **Authorization, enforced twice:** Postgres RLS (`supabase/migrations`) plus server-side checks in each `DataStore` method (`src/lib/store/policy.ts`). Private rows are visible only to their owner. Group rows are visible only to current members. Groups, memberships and invites are created only through `SECURITY DEFINER` RPCs. Only the `role` column of a membership is updatable, only by the owner, and never to `owner`. Non-members get the same 404 as a missing record, so IDs leak nothing.
- **Tamper-proof saves:** search results are HMAC-signed on the server. Saving verifies the signature, so a client can't store a fabricated "live" fare.
- **Input validation:** Zod at every server-action and search boundary, plus DB check constraints and size limits.
- **Abuse protection:** rate limits on searches (20/min), magic-link requests, invite-code guesses and alert checks. Shared across instances through Supabase when `SUPABASE_SERVICE_ROLE_KEY` is set, otherwise in memory per instance.
- **Web hardening:** CSP, `frame-ancestors 'none'`, nosniff, a strict referrer policy and permissions policy, and HSTS in production. Server-action origin checks are built into Next.js. Errors are generic and logged server-side.
- **Secrets:** provider keys are read only in `server-only` modules and are never sent to the browser.
- **Encryption, honestly:** this is **not end-to-end encrypted**. The server must read searches to query providers, and group data is readable by the server and group members. You get TLS in transit and the platform's encryption at rest. See `/privacy` in the app.

## Tests
```bash
npm run lint
npm run typecheck
npm test           # Vitest: validation, authz boundaries, notable logic, provider mapping & failure handling, token signing
npm run build
supabase test db   # pgTAP RLS tests (needs Docker); pass in #136's workflow (run 47712209004, 40/40), weekly once #136 merges
```

## Deployment
- Vercel or any Node host. Set `APP_SECRET`, `NEXT_PUBLIC_SITE_URL`, the Supabase variables (including the server-only `SUPABASE_SERVICE_ROLE_KEY`), `HEALTH_TOKEN` (after #134 merges), and the provider tokens in the runtime environment. Only the `NEXT_PUBLIC_*` values must also be present when building. Keep server-only secrets out of the build environment where your host allows it. Operations guide: [docs/RUNBOOK.md](docs/RUNBOOK.md).
- Demo mode is per-process memory, so don't run a public production deployment in demo mode.
- Multi-instance or serverless: rate limits and provider budgets are shared when `SUPABASE_SERVICE_ROLE_KEY` is set. The search result cache is still per instance (marked `shortcut:` in code).
- Price alerts are checked on demand ("Check now"). Background checks need a scheduler (Vercel Cron / Supabase pg_cron) plus a notification channel; this isn't built yet.
