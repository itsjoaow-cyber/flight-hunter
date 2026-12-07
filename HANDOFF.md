# HANDOFF: Flight Hunter

## Start here — authoritative current state (2026-12-03)

> **Do not append to this file** (issue #93). Each task writes its own handoff in [`docs/handoffs/`](docs/handoffs/README.md). This file changes only in docs-only reconciliation PRs that fold merged handoffs into the summary below; everything after the summary is frozen history.

This section supersedes older status, “work in progress,” branch, port, and next-step statements below. The remainder is retained as a chronological engineering record. Use [`docs/roadmap.md`](docs/roadmap.md) for current task claims, team lanes, blockers, and next executable work.

### Merged on `main`

- **Core flight reliability:** exact route/date/cabin/party searches, explicit source coverage, signed quote binding, fresh return and booking-option checks, two-minute checkout expiry, refresh before handoff, market/currency separation, and seller-confirmed airline-direct handoff evidence. The final price, baggage, fare rules, passenger eligibility, and availability still belong to the airline checkout.
- **Seller confirmation boundary:** a generic airline homepage, search page, OTA/metasearch link, cached price, publisher post, sandbox result, or a different itinerary is never a verified checkout. Existing supported airline handoffs require the exact selected itinerary and a fresh supplier recheck immediately before continuing.
- **Connection protection:** connecting itineraries carry explicit `protected`, `self_transfer`, or `unknown` evidence. Missing legacy evidence remains unknown; current providers do not claim affirmative protection. Unknown and self-transfer options stay visible but cannot receive trusted highlights or lowest-price ribbons. Nonstop itineraries remain eligible because connection protection is not applicable.
- **Price coverage:** every fare carries `all_in`, `fare_only`, or `unknown` price coverage. “All-in” requires explicit confirmation of mandatory charges and the baggage requested for comparison; current providers are mapped conservatively and none is called all-in. Fare-only and unknown prices remain visible but are separated from all-in comparisons, and unknown coverage cannot receive a trusted ribbon.
- **Skyscanner boundary:** researched only. Live Prices access requires partnership approval and credentials; it is not enabled and no inventory or checkout from Skyscanner is claimed.
- **Surprise Me:** merged price-first worldwide discovery with quota-aware hunt depth, provider/month coverage, explicit demo labels, price ordering, supported trip-length buckets, and handoff into exact search. Explore prices are recently observed discovery leads. Taxes, fees, baggage, fare rules, availability, and final payable totals are unconfirmed until the exact itinerary is freshly checked.
- **Stabilization:** production demo-auth safeguards, same-origin return-path validation, stable production secret requirements, log redaction, trusted visitor identity, provider-budget checkout reserve, crawler/prefetch protection, impossible-date validation, equal-source date comparisons, corrected price wording, and Playwright desktop/mobile coverage.
- **Tracking evidence:** PR #70 (`f85af85`) preserves `all_in`, `fare_only`, and `unknown` coverage through price history, alerts, notifications, and flexible-date memory, and prevents cross-scope savings and target claims.
- **Weekend Hunter:** issue #74 / PR #75 adds `/weekends`, a deterministic planner for upcoming U.S. federal-holiday long weekends (observed-day rules computed) and the next six ordinary weekends. Each one shows the best exact trip windows for 0, 1 or 2 weekdays off; the counts include travel days. With an airport selected, each window opens the existing exact-date `to=ANY` search, one user-initiated cached request. The planner makes no provider calls and shows no prices. Other countries' holidays and employer calendars are not covered.
- **Reliability Phase 1 (issue #131, 2026-12-06, owner-approved):**
  - #133: Supabase errors fail secure.
  - #135: local rate-limit pruning fix.
  - #137: SerpApi-gated search caps.
  - #139: default Duffel and Travelpayouts budgets, 401 auth pause, provider error logs, startup provider-mode log.
  - #134: `/api/health` with status-only public output and `HEALTH_TOKEN` detail.
  - #136: Dependabot, nightly CI, and the RLS pgTAP workflow. This was the first RLS execution: 40/40 passed.
  - #138: README fixes and `docs/RUNBOOK.md`.
  - Manifest: `docs/handoffs/2026-12-06-reliability-131-phase1-manifest.md`.
- **Presentation:** NIP Hunter brand system is active. Surprise Me destination cards now resolve to a place-relevant licensed photo with attribution or an explicit global fallback.

### Verified baseline

**Current (2026-12-06):** main `6dd0b1c` passed CI. The Phase 1 code head `3aa1eba` passed [run 47714297732](https://github.com/itsjoaow-cyber/flight-hunter/actions/runs/47714297732): audit, lint, TypeScript, **368 unit tests in 41 files**, the production build, and **43/43 Playwright browser tests**. The RLS pgTAP tests passed 40/40 on the #136 PR branch, in [run 47712209004](https://github.com/itsjoaow-cyber/flight-hunter/actions/runs/47712209004) and [run 47713097298](https://github.com/itsjoaow-cyber/flight-hunter/actions/runs/47713097298). The workflow has not yet run on `main`: it runs weekly, on manual dispatch, and on PRs that touch `supabase/**`. The paragraph below is the earlier baseline.

PR #75 head `de30e15` passed [CI run 188](https://github.com/itsjoaow-cyber/flight-hunter/actions/runs/47258701417): production dependency audit with zero vulnerabilities, lint, TypeScript, **245 unit tests** in 30 files, the production build, and **16/16 Playwright browser tests** (desktop and mobile). The previous baseline (PR #70) was 235 unit and 15 browser tests. Treat future branch-local counts as branch evidence until merged and rechecked.

### Weekend Hunter delivery record (issue #74, PR #75, Team B)

Claimed 2026-12-03 22:16 EST. Files: `src/lib/weekends.ts`, `src/lib/weekends.test.ts`, `src/app/weekends/page.tsx`, `src/components/weekends.tsx`, `src/app/page.tsx`, `e2e/core.spec.ts`, `e2e/mobile.spec.ts`. Evidence: CI run 188 (above). Before CI, the branch also passed `npm run check`, 16/16 Playwright locally (using the container's preinstalled Chromium through an uncommitted `executablePath` override), and `npm audit --omit=dev`. Desktop 1280px and Pixel 7 renders were reviewed. Team A review on PR #75 asked for post-merge documentation and bounded coverage copy, and both are applied. Not run: `supabase test db` (no data-access change). Next: market-specific holiday calendars; a multi-weekend hunt only with an explicit per-hunt request budget like Surprise Me depth.

### Automated accessibility checks (issue #88, Team C)

Claimed 2026-12-04 (ET). Added `@axe-core/playwright` (dev dependency) and `e2e/a11y.spec.ts`: axe WCAG 2.0/2.1 A/AA scan of home, exact search, Surprise Me, Weekend Hunter, privacy and not-found, run in both the desktop and Pixel 7 projects (`playwright.config.ts` mobile `testMatch` now includes `a11y.spec.ts`); fails on serious/critical violations. First run found one real violation on every page: the header logo link's `aria-label="NIP Hunter home"` did not match its visible text (label-content-name-mismatch); the label was removed so the logo's own accessible name ("NIP Hunter") is used. Local results: `npm run check` passed (245 unit tests); full Playwright 28/28 (desktop + mobile) using the container Chromium via an uncommitted `executablePath` override. Not covered: manual screen-reader/keyboard review, moderate/minor axe findings, pages needing sign-in or provider data. Next: extend scans to signed-in pages (saved, groups) and result states with open dialogs/menus; review color contrast on moderate findings.

### Loading skeletons (issue #82, Team C, 2026-12-04)

Added `loading.tsx` (role=status, spinner, pulse skeletons) for `/saved` only. Skeletons for `/groups` (its boundary also wraps `/groups/[id]`), `/groups/[id]` and `/deals/[id]` were removed after CI e2e showed a route-level `loading.tsx` streams HTTP 200 before `notFound()`, breaking the 404 for inaccessible groups; do not re-add without a status-safe approach. Ran: lint clean, typecheck clean, 245/245 unit tests, production build OK. Browser tests and visual checks were NOT run. Next: browser test covering a loading state; mobile visual pass on `/weekends`.

### Researched or draft — not live

- PRs #48 and #49 were closed without merge. Their stale/synthetic provider evidence does not establish licensed inventory, live authentication, exact-itinerary coverage, or seller-confirmed checkout.
- **Ignav:** its official public material requires an API key and describes 1,000 one-time free requests followed by $2 per 1,000; search results may be reused for 30 minutes. Its booking links may lead to airlines or OTAs, and its sourcing/licensing remains unresolved. It is not enabled.
- **LetsFG:** its official public material requires an API key and a connected Revolut payment method; the documented allowance is 200 searches after booking, then 500 searches for $5. PR #48's keyless sandbox result was synthetic only. It is not enabled.
- Ignav, LetsFG, Skyscanner, live Duffel, hotels, cars, background alert delivery, and other future modules are not enabled unless their own current section explicitly records approved access and real verification. No paid account, purchase, or production deployment is authorized by this document.

### Owner/deployment blockers

- Run Supabase RLS tests against a real configured database; they have not been executed.
- Define the production host, trusted client-address header, `APP_SECRET`, `NEXT_PUBLIC_SITE_URL`, and shared rate-limit/budget state before multi-instance deployment.
- Provider activation, billing, and any live smoke-test budget require owner approval.
- Routine reversible design improvements may proceed with rendered desktop/mobile, accessibility, and regression evidence. A major rebrand or irreversible change still requires owner approval. NIP Hunter remains a working brand pending trademark and domain clearance.

### Next safe priorities

1. Close the remaining downstream evidence gaps in split-ticket and notable-price comparisons; do not compare different price coverage or protection scopes.
2. Evaluate future providers one at a time against current official authentication, licensing, coverage, price-scope, connection-protection, itinerary, expiry, and seller-handoff requirements.
3. Run Supabase RLS tests and complete production host/shared-state prerequisites when owner-controlled infrastructure is available.
4. Improve the established design with rendered responsive/accessibility evidence while keeping unavailable modules hidden or clearly labeled.

---


_Last updated: 2026-11-29 by Claude Code (Opus 5.5). All work is committed on branch `feat/flight-hunter-mvp` (not merged to `master`; no remote configured)._

## Implemented
- New Next.js 16.4 app (App Router, TS, Tailwind v4, Supabase, Zod). The repo was empty before this session.
- **Search:** origin, up to 5 destinations or "anywhere", exact or flexible window (â‰¤62 days, nights range), one-way, travellers, cabin, budget, currency, direct-only. Shared Zod validation on client and server (`src/lib/search/schema.ts`) with per-field explanations.
- **Providers** (`src/lib/providers`): `FlightProvider` interface. Duffel (live offers; sandbox detection), Travelpayouts (cached fares; supports anywhere), demo (deterministic sample data). The orchestrator handles per-provider 15s timeouts, partial results, rate-limit/auth/unavailable notices, unsupported-combination notices, a same-currency budget filter, and a 5-min cache.
- **Honesty:** every `Deal` has a `dataKind` (live/cached/test/sample) shown as a badge, a fetched-at time, an estimate flag, and a booking link out. "Below similar results" only appears with â‰¥5 comparable fares in the same search (`src/lib/deals/notable.ts`).
- **Accounts:** Supabase magic link, or signed-cookie demo personas when Supabase isn't configured. Sign out.
- **Saved:** private shortlisted fares, saved searches (re-run), price alerts with on-demand "Check now".
- **Groups:** create, invite code + link (owner/admin only), rotate code, join, roles (owner/admin/member), promote/demote, remove/leave, group searches, group shortlist with ðŸ‘/ðŸ‘Ž voting, notes.
- **Deal detail** page with "why this fare" (or an explicit "no claim" message).
- **Security:** RLS migration, server checks via `policy.ts`, HMAC-signed results, rate limits, CSP and security headers, generic errors, a privacy/security page.

## Key files
`src/app/actions.ts` (all mutations) Â· `src/lib/store/{types,policy,memory,supabase,demo-db}.ts` Â· `src/lib/auth/{session,sign}.ts` Â· `src/lib/providers/*` Â· `supabase/migrations/20261129000000_init.sql` Â· `supabase/tests/rls_test.sql` Â· `next.config.ts` (Tailwind loader + headers) Â· `src/proxy.ts`

## Decisions & assumptions
- **Amadeus Self-Service was shut down on 17 Jul 2026**, so Duffel and Travelpayouts were chosen instead (see README for access and cost).
- Duffel offers are not bookable in-app (no ordering/payments implemented). Their link opens a Google Flights search for the same route and dates.
- Duffel prices aren't currency-converted, so the budget filter applies only to same-currency fares (with a notice).
- Travelpayouts prices are per adult and economy only: multi-adult totals are flagged as estimates, and the provider is skipped for other cabins.
- `cacheComponents` / `partialPrefetching` from the scaffold were turned off (every page is per-user and dynamic).
- Vitest pinned to 3.x: Vitest 5's rolldown native binary was blocked by Windows Application Control on this machine. The user later said they turned that protection off. Staying on 3 still works everywhere.
- Owners can't leave their own group, and there's no "delete group" UI yet (the RLS delete policy exists).

## Verification (actually run, 2026-11-29)
- `npm run lint`: pass
- `npm run typecheck`: pass
- `npm test`: 4 files, 37 tests pass (validation, authz boundaries incl. ID tampering/roles/invites/removal, notable logic, Duffel mapping, TP window filter, HTTPâ†’error mapping, partial results, demo fallback, token forgery, rate limiter)
- `npm run build`: pass, no warnings
- Manual browser run in demo mode (`npm start`): validation errors; sign-in as Ana; anywhere search; share fare to group; group page; Cleo gets 404 on the group URL; Cleo joins via invite link; voting; deal detail at 375px; no console errors.

## Duffel sandbox verification (2026-11-29)
- A `duffel_test_` token is in the Git-ignored `.env.local` (never commit it; the user should rotate it because it was pasted into a chat).
- Ran EWRâ‡„LAX round trip, 29 Dec 2026 to 5 Jan 2027, 2 adults, economy, through the app UI. 3 offers came back (Duffel Airways, Frontier).
- Cross-checked each displayed offer ID via `GET /air/offers/{id}`. `total_amount`/`total_currency` matched the stored and displayed totals to the cent (e.g. `586.66 USD` shown as `$586.66`). The offers have 2 adult passengers, `live_mode: false`, and the correct slices.
- UI shows "total Â· 2 travellers" and the badge "Sandbox, not a real price".
- **Bug found & fixed:** `formatMoney` dropped cents for amounts â‰¥ 100 (618.68 displayed as $619). It now shows cents unless the amount is whole; there's a test in `providers.test.ts`.
- **Fixed:** the header banner said "sample data" even when a real provider was configured. It now only mentions demo accounts in that case.

## Airport autocomplete (2026-11-29)
- **Picker** (`src/components/airport-picker.tsx`) for From and every destination: ARIA combobox, tap/arrow keys/Enter/Escape. The selected state is a card showing the full name, a large code and city/country. Destinations are a list of cards plus an "Add another destination" picker (max 5). Hidden inputs keep the existing URL format (`origin=NYC&to=PAR,LIS`), so saved searches and links are unchanged.
- **Data:** OurAirports (public domain) filtered to IATA + scheduled service gives 4,008 airports, plus 23 curated metros (`src/data/metros.json`). Served statically at `/api/airports` and searched in the browser. Details and update steps: `docs/airports.md`.
- **Ranking** (`src/lib/airports/index.ts`): exact code first; metro "All airports" first, followed by its member airports; accent-insensitive.
- **Fare search:** Duffel accepts metro codes natively (verified in sandbox: one request), so no fan-out. `runSearch` filters every provider's results to the chosen airports (outbound and return), removes duplicate offers, and shows a notice naming the hidden airports. Cards show the actual airports plus "Return X â†’ Y" when they differ.
- **Validation:** a destination inside the origin's metro (NYC â†’ EWR) is rejected. Unknown codes from old saved searches still run, with a warning.
- **Fixed:** demo data/homepage used MRK for Marrakesh (it's RAK; MRK is Marco Island). Also fixed the header "Sign in" wrapping at phone width.
- **Browser-verified (desktop + 375px):** EWR, New York, Paris, Sao Paulo suggestions; tap/arrows/Enter/Escape; NYCâ†’EWR clash message; saved group search LISâ†’RAK,ATH reopens with both destinations pre-filled; legacy MRK URL reopens with notice; Anywhere unchanged.
- **Duffel sandbox via picker:** NYCâ†’PAR, 29 Dec 2026 to 5 Jan 2027, 2 adults. Results used EWR/JFK â‡„ ORY with mixed return legs flagged. 3 offers cross-checked by ID with `GET /air/offers/{id}`: legs, `total_amount` to the cent (e.g. 1390.98 USD), 2 adults, `live_mode:false`. JFKâ†’PAR returned only JFK legs. `npm run airports:check-duffel`: all 23 metros consistent.

## NOT verified
- **Supabase path end-to-end**: no project or credentials. `SupabaseStore`, the magic-link flow, `proxy.ts` refresh and the migration have not run against a real database.
- **`supabase/tests/rls_test.sql`** has not been executed (no Docker/Supabase CLI here).
- **Travelpayouts adapter** has not been called with a real token. The mapping follows the public docs (`GET /aviasales/v3/prices_for_dates`); field names may need adjusting. Its metro handling (`origin_airport`/`destination_airport`) is unverified; rows without those fields are dropped.
- No "All airports" yet for cities whose code equals an airport code (IST, SHA, DFW, HOU, DXB, BKK, MEL); see docs/airports.md.
- Screen-reader behaviour of the picker was checked via the accessibility tree only, not with a real screen reader.
- Duffel: only the sandbox exact-date round trip has been exercised. The one-way and flexible-window paths, `max_connections` (direct only) and live mode haven't been run.

## Next steps (in priority order)
1. Create a Supabase project, run `supabase db push`, then `supabase test db`. Fix any RLS test failures. Smoke-test sign-in â†’ save â†’ group flows with two real accounts.
2. Duffel round-trip mapping is verified (see above). Still to do: a one-way and a flexible-window Duffel search, and a Travelpayouts token run (check the `link` and `currency` fields).
3. Set `APP_SECRET` in every non-demo environment.
4. Add "delete group" for owners and ownership transfer.
5. Background alert checks (Vercel Cron or pg_cron) plus email notifications. Move the rate limiter and cache to a shared store for multi-instance deploys.
6. Optional: nonce-based CSP (currently `'unsafe-inline'` scripts, marked `shortcut:` in `next.config.ts`).

## Search design update (isolated checkout)
- Exact airport codes now also surface their parent metro as the second option in both airport pickers. EWR and CDG have regression coverage.
- Added an interactive date range calendar for exact and flexible searches, including paired selection, keyboard month-boundary navigation, day limits, and a Friday-to-Monday shortcut. Existing query parameter names and provider adapters are preserved. Weekend color indicates day of week, not a fare estimate.
- Refined the shared typography and loaded the Geist assets included in the installed Next.js distribution. Check those font paths when upgrading Next.js.
- Verified npm run lint, npm run typecheck, and 53 Vitest tests. Tested the actual search-form components in an offline Chrome preview at 375px and 1080px, including flexible, one-way, metro suggestions, and the weekend shortcut.
- Full Next.js production build remains unverified. Turbopack could not connect to its CSS worker in the isolated environment. After applying the patch to the active branch, run npm run check and test the normal search page.

## Public deal discovery branch
- Added a home link, `/public-deals` reader and fixed-source `/api/public-deals` RSS handler. Leads have source links, publication dates, text and NYC-area filters, and an explicit unverified status. Publisher errors link back to the source.
- Changes made on the remote feature branch. Local git status, npm checks, and browser testing were unavailable. The web lookup returned 403 for the RSS endpoint. Verify upstream access in the target deployment, run `npm run check`, and smoke-test `/public-deals` and the unavailable state before merging.

## Airline-direct work in progress
Shared fare cards and saved detail views no longer present existing aggregator links as booking actions. Search cards support on-demand Duffel exact-offer refresh with signed result validation, per-client rate limiting, expiry, party-size and sandbox/live checks. No existing provider supplies a verified airline checkout link. Next: integrate a permitted source with exact airline handoffs, verify checkout and rank comparable totals. Six isolated mocked checks of refresh logic passed (unchanged/changed/expired/party size/mode/offer ID). Full npm checks, live supplier response and local UI remain unverified on this branch.

## Draft PR #2 fare recheck handoff (2026-12-01)
- Working in an isolated clone of `feat/airline-direct-results` at draft PR head `00101b7`. Existing local checkouts were preserved.
- Claude Code 2.1.330 used the existing sign-in and completed a read-only review before edits. It identified missing exact-offer coverage, the stale indirect booking-link assertion, and the need for a per-offer throttle and clearer supplier errors.
- Codex reproduced the failing assertion, updated it, and added Duffel coverage for exact GET-only retrieval, sandbox confirmation, price and currency changes, invalid results, and invalid IDs. In `refreshOffer`, Codex added a per-offer rate limit and distinct responses for upstream throttling and credential rejection.
- Baseline `npm run check` failed on the old booking-link assertion (52 of 53 tests passed). After the fixes, typecheck and all 31 provider tests passed.
- At 78% used in the Codex five-hour window, Claude took over one implementation task and added only `src/app/actions.test.ts`. Codex reviewed it and ran the full `npm run check`. Lint, TypeScript, all 67 tests, and the production build passed. Supplier tests used fixtures.
- Independent airline-site baseline: JetBlue accepted NYC to AUA, 2027-03-05 to 2027-03-08, two adults. Selected nonstop JFKâ€“AUA at 9:30 a.m. and AUAâ€“JFK at 4:45 p.m., both Main Base. The cart and Traveler Details page showed USD 1,010.88 total (USD 505.44 per adult). No traveler or payment details were entered. Flight Hunter did not generate this checkout session. No authorized airline checkout integration or local live fare credentials have been established. Next action: add the published-deal entry point to the existing search form and verify the Aruba flow at desktop and phone widths.

## Published lead search entry point (2026-12-01)
- Added â€œCheck this tripâ€ to the existing publisher cards. It seeds the same search form with unambiguous route matches, asks for missing airports, and keeps a validated original-post link on the form and results. No headline price or dates are carried into the search.
- `npm run check` passed lint, TypeScript, 71 tests and the production build. Browser: live feed showed 16 posts. The Brussels post prompted for an airport. The Aruba post prefilled NYC and AUA, accepted March 5â€“8 and two adults, and showed actual JFK/LGA/EWR airport codes in clearly labeled sample results. Original post remained available. At 375 px, the prefilled form and results had no horizontal overflow.
- Latest local server is http://localhost:3001/. PR #1 still has its own server on port 3000. The March Aruba result shown by the app uses sample data. JetBlueâ€™s separate, manually observed checkout was USD 1,010.88 for two adults.
- Prospective live integration: Skyscanner Flights Live Prices documents pricing options with booking links but requires Partnerships approval and an API key. Duffel Links hosts its own checkout. The existing Travelpayouts Data API supplies cached leads. Its live Aviasales Search API requires approval and at least 50,000 monthly active users. No matching credential was found in the Flight Hunter checkouts or shell environment.
- Next: show actual provider coverage and returned carriers, display per-person totals, and keep comparisons within one currency and data kind.
 
## Search coverage handoff (2026-12-01)
- Branch `feat/airline-direct-results`, pushed head `7c2793a`, draft PR #2. Full check passed with 71 tests. At 95% used in the Codex five-hour window, Claude will own the next scoped edit.
- Implement provider coverage and party-price readability only. Show which configured sources were attempted, unavailable, or skipped and the named carriers in matching live results. Never imply every airline was checked if the provider does not report that coverage. Show a per-traveller average under party totals and keep live, cached, sandbox, and sample results visibly separate. Sort by price within the same currency and data kind and keep all result filters. Add narrow regression coverage. The app must still offer no checkout button while there is no itinerary-specific airline link.
- Existing PR #2 app is running at http://localhost:3001/. No live fare gateway credentials were found. JetBlueâ€™s independently observed cart is documented above. Expansion to wide discovery, market comparisons, and itinerary alternatives follows after establishing live access.
- Done (Claude Code, 2026-12-01): per-search source coverage (searched/failed/skipped with reason, carriers only from matching live results, labeled "full airline coverage is unknown"), per-traveller average under party totals, ranking only within the same data kind + currency (live â†’ cached â†’ sandbox â†’ sample), and a results-limit notice that can no longer push live offers out behind cheaper cached leads. Files: `src/lib/deals/compare.ts` (+test), `src/lib/providers/index.ts`, `src/lib/format.ts`, `src/components/{provider-status,results,deal-card}.tsx`, `src/app/search/page.tsx`.
- Verified: `npm run check` passed (lint, tsc, 77 tests, build). Browser at http://localhost:3001/ for NYCâ†’AUA, 2027-03-05â†’08, 2 adults: coverage box shows "Demo data: searched, 9 sample matching results", per-traveller averages render, no booking link, no horizontal overflow at 375 px. Still demo data only: no live credential exists.
- Next action: obtain a live fare source (Duffel live token for rechecked quotes; Skyscanner Live Prices partnership for airline booking links). Without one, airline-direct checkout cannot be produced by the app.

## Airline-direct handoff via SerpApi Google Flights (2026-12-01, Claude Code)
- Owner created a free SerpApi account (250 searches/mo) and approved the no-scraping exception; `SERPAPI_API_KEY` is in `.env.local` (gitignored). Note: PowerShell `Add-Content -Encoding utf8` writes a BOM that breaks the first env var; the file was rewritten without one.
- New provider `src/lib/providers/serpapi.ts` (first in `REAL_PROVIDERS`): â‰¤2 requests per search (`SERPAPI_MAX_REQUESTS`), maps actual airports, flight numbers, airlines. Round-trip cards show Google's cheapest pairing as an "estimated total" until checked.
- "Check airline booking" (`checkAirlineBooking` in `actions.ts`, `components/airline-check.tsx`): fetches the cheapest return + fresh booking options (`no_cache`), refuses if flights, party size or currency don't match, shows price changes, lists airline-sold fare brands (bags, change/refund terms, party total + per-traveller avg) with "Continue to {airline}", and lists agencies (Expedia etc.) without any link. Handoff forms only POST `u` to the fixed `https://www.google.com/travel/clk/f`; CSP `form-action` now allows www.google.com. Checks are cached 10 min per offer and limited to 10/hour per client.
- VERIFIED WITH REAL DATA: NYCâ†’AUA, 2027-03-05â†’08, 2 adults: 13 live itineraries (American, Copa, Delta, JetBlue, United). Booking check on B6 1057/B6 1058 returned six JetBlue fare brands (Main Base $1,011 â€¦ Even More Flex $2,135) and nine agencies. Clicking "Continue to JetBlue" from the app landed on JetBlue's cart: B6 1057 JFK 9:30amâ†’AUA 3:18pm Mar 5, B6 1058 AUA 4:45pmâ†’JFK 8:32pm Mar 8, Main Base, 2 travelers, $1,010.88. No passenger/payment data entered. (Browser pane blocks new tabs, so the in-tab test removed `target` client-side only.)
- `npm run check`: lint, tsc, 82 tests, build passed. Phone 375 px: no overflow. Quota used today â‰ˆ 12 of 250.
- Return picker (follow-up commit): "Check airline booking" now lists fresh return flights for the outbound (1 search), the traveller picks one (signed `serp-return` token binds booking token, price and flights to the deal), then booking options load (1 search) and are refused if the return flights differ. Verified live: picked B6 158 (6:00pm) instead of the cheapest-first B6 1058; JetBlue's cart showed B6 1057 + B6 158, Main Base, 2 travelers, $1,010.88. Mixed-airline returns (e.g. Delta DL 612, +$592) appear when Google sells them together. 84 tests pass.
- Known gaps / next: flexible windows only sample 2 date pairs; "anywhere" is not supported by this source; no point-of-sale/currency comparison yet (gl=us only); mistake-fare detection, alternates/split tickets, hidden-city not started.

## Product review and redesign (2026-12-01, Claude Code)
- Audit: Claude walkthrough of every screen at desktop/phone + a parallel read-only a11y/UX code audit (subagent). Main problems: results lacked times and an at-a-glance answer, "estimated total" mislabelled Google round trips, sign-in prompt repeated on every card, wordy sources box above fares, calendar used a separate teal palette, hardcoded zinc/orange everywhere (dark-mode contrast failures), white-on-orange primary button below AA, calendar was ~30 tab stops, EUR/Lisbon defaults for a NYC user, mobile home pushed the form below the fold.
- Design system: semantic tokens in `globals.css` (`canvas/surface/soft/ink/muted/line/accent*/sky`, auto light/dark) mapped into Tailwind; `ui.tsx` primitives rebuilt on them (`btn.*` min 44px, `input`, `fieldLabel`, `Card`, `Badge`, `Notice`, `EmptyState`); calendar re-themed to the shared palette. All hardcoded zinc/orange classes in `src/**/*.tsx` replaced.
- Results: boarding-pass card (outbound times, airports, duration/stops line, +1 day marker) using new optional `Deal.departTime/arriveTime/arriveDayOffset` from SerpApi; price label says what the number is ("round trip from" / "round-trip total" / "estimated total"); highlight tiles (Cheapest — "lowest among airlines checked", Cheapest nonstop, Fastest) that set sort/filter; airline filter; one sign-in line; check panel full-width with progress labels, one-line `role=status` summary, "Start over", extra fare brands and agencies collapsed, new-tab hint.
- Search page: route title ("New York ? Oranjestad, Aruba"), trip chips, coverage collapsed into a disclosure below results, duplicate provider notice removed, card-shaped loading skeleton.
- Home: hero badge/copy and "Book with the airline" card only when SerpApi is configured (no false claims in demo mode); NYC ideas; chips scroll horizontally on phones; USD default; "Search flights" CTA.
- A11y: calendar roving tabindex + focus on open + PageUp/Down + spoken "departure/return/in selected range" + linked errors; date-type fieldset with visible focus; airport picker closes on blur; 44px targets; group headings always present; dark-mode skip link.
- Other: deal feed is a server page with metadata + restyled cards (Unverified lead badge, "Check this trip" button, "Read post ?"); delete confirmations on Saved; traveller-facing provider copy; cached-price explainer no longer contradicts itself.
- Verified: `npm run check` (lint, tsc, 84 tests, build). Browser: desktop + 375 px phone (no horizontal overflow), dark + light, live NYC?AUA search, return pick and fare panel on phone, calendar keyboard behaviour. Not checked: screen reader run-through, groups/saved screens while signed in, automated contrast tool.

## Exact booking recheck follow-up
- Scoped booking checks and signed return selections to the full signed search quote. Rechecks enforce leg count, flight numbers, travel dates and actual endpoint airports, and discard previous checkout options when a new check is rate-limited or the selection is invalid.
- Added regression cases to `serpapi.test.ts`. Ran the modified booking action and provider in a Node 24 isolated harness with mocked supplier responses. Verified same-quote cache reuse, USD/EUR isolation, return selection binding, valid round trip, altered travel date, changed return airport, and collapsed legs. No live API call; project dependencies unavailable here. Run `npm run check` on the integrated branch before merge.

## Online airline price comparison
- The booking panel now ranks only airline quotes with a validated online handoff. Phone-only, unlinked airline, and agency quotes remain visible separately. Unknown baggage and fare rules are labeled. The comparison describes differences against the initial search without asserting the same fare brand changed price.
- Added booking-options.ts and two regression tests. Both test bodies passed in an isolated Node 24 harness; the full npm check and browser run remain pending on this branch. No supplier request or checkout was made.

## Cabin verification for airline checkout
- The SerpApi adapter now checks the cabin of each segment during outbound discovery, return selection and the final booking-options recheck. Missing or mismatched cabin evidence suppresses the handoff. Added regression coverage in `serpapi.test.ts` and checked the supplier's selected-flight travel_class schema at https://serpapi.com/google-flights-booking-options.
- Executed the changed adapter in an isolated Node 24 test harness with mock supplier data: four supported cabin labels, one matching checkout, four missing/changed return cabins and a mixed return-options list passed. No live quota was consumed. Full app checks and a new live checkout remain pending.


## Short-lived airline checkout quotes
- Airline-direct checkout handoffs now expire two minutes after the supplier check. The UI removes every airline checkout button at expiry, shows a warning, and requires a new supplier request before reopening checkout. Each form also checks the deadline at submission time, so background-tab timer throttling cannot send a stale handoff. The server cache uses the same two-minute limit, so the refresh cannot silently reuse the prior ten-minute response.
- Added a provider regression assertion that `expiresAt - checkedAt` equals the shared handoff TTL. Performed exact source-transform assertions for all five edits. Full `npm run check`, browser timer behavior, and a new live checkout remain pending because this remote workspace has no project checkout or dependencies; no live quota was consumed.


## GitHub CI verification
- Added `.github/workflows/ci.yml` with read-only repository permissions, exact `npm ci` installation, Node 24, a production-dependency audit, and the full `npm run check` on pull requests and `main`.
- Updated the workflow to the current Node-24-backed `actions/checkout@v7` and `actions/setup-node@v7` after the first run exposed deprecation warnings from v4.
- GitHub Actions run 46660002639 passed on the PR merge commit: the production audit found 0 vulnerabilities; ESLint and `tsc --noEmit` passed; all 88 tests in 10 files passed; Next.js 16.4.6 compiled and generated all 15 routes. `npm ci` still reports three development-tool advisories (one moderate, two critical), but `npm audit --omit=dev --audit-level=high` confirms none are in production dependencies.
- No SerpApi request or airline checkout was made. Remaining for this branch: exercise the two-minute expiry in a browser and complete one fresh live airline-cart verification before merge.


## Comparable airline fare coverage
- SerpApi's booking-options schema exposes baggage as human-readable policy strings and may return ranges such as `1st checked bag: 99-187`; it does not define a safe per-passenger/per-trip numeric basis. Source checked 2026-12-01: https://serpapi.com/google-flights-booking-options. Flight Hunter therefore does not invent an all-in baggage total from those strings.
- Online airline fares remain sorted by base price for readability, but a lowest comparable fare is labeled only when every online airline option reports the same normalized baggage policy. If policies differ or are missing, the panel explicitly says no cheapest all-in airline is labeled.
- The booking panel now enumerates online fare count, distinct airline sellers, baggage-policy coverage and fare-rule coverage, and continues to exclude agencies and phone-only quotes from the airline-direct comparison. Each displayed amount is labeled `base fare total`.
- Added two comparison regression cases for identical, different and missing baggage policies. GitHub Actions run 46678026260 passed: production audit found 0 vulnerabilities, ESLint and TypeScript passed, all 90 tests in 10 files passed, and the Next.js production build generated all 15 routes. No live provider quota was consumed.


## Exact Google handoff body encoding
- SerpApi's official booking-options contract says a supplied `post_data` body must be sent as-is without decoding, re-encoding or modification. Source checked 2026-12-01: https://serpapi.com/google-flights-booking-options.
- The client handoff remains a one-field HTML form to the fixed Google booking endpoint. The server now accepts a `post_data` body only when it contains exactly one non-empty `u` field and its raw bytes already equal the browser's canonical serialization. This proves rendering the hidden input will reproduce the supplier body exactly.
- Regression coverage accepts canonical plain and percent-encoded plus tokens, and rejects extra fields, duplicate `u`, alternate percent encodings and `%20` space encoding. GitHub Actions run 46684150335 passed: production audit found 0 vulnerabilities, ESLint and TypeScript passed, all 90 tests in 10 files passed, and the Next.js production build generated all 15 routes. No live provider quota or checkout was used.


## Expiry refresh cache margin
- The booking cache now expires five seconds before the two-minute airline handoff. This prevents the expiry-triggered `Refresh airline prices` action from racing the cache and receiving the same quote it is replacing.
- Added an action-level fake-clock regression test with the real signed quote key and cache path: the response is reused at 114,999 ms, then a new mocked supplier request is required at 115,001 ms and receives a fresh two-minute handoff lifetime.
- GitHub Actions run 46694127908 passed: production audit found 0 vulnerabilities, ESLint and TypeScript passed, all 91 tests in 10 files passed, and the Next.js production build generated all 15 routes. No live provider quota or checkout was used.


## Point-of-sale market is separate from currency
- Added an explicit market selector for the United States, United Kingdom, France, Germany, Brazil, Canada, Japan, Australia, India and the United Arab Emirates. The selected market is preserved in saved/rerun URLs and shown separately from the display currency in search details.
- SerpApi's Google Flights request now sends the selected two-letter market as `gl` on both initial search and every no-cache return/booking recheck. Fare IDs include both market and currency so the same flights from different points of sale cannot collide.
- The airline-check panel records the market used and explains that it is a supplier country setting, not proof of physical location or eligibility for local residency/payment rules. Other providers continue to ignore the optional setting unless they explicitly support it.
- This follows SerpApi's official Google Flights parameters: `gl` defines the country/market while `currency` independently defines the returned-price currency. Sources checked 2026-12-01: https://serpapi.com/google-flights-api and https://serpapi.com/google-countries.
- Regression coverage validates the curated market list, defaults old saved searches to the U.S. market, preserves explicit markets through URLs, proves initial search and fresh checkout requests carry `gl`, and separates fare IDs by market. No claim is made that a different market is cheaper; exact prices still require a current supplier result and airline checkout recheck.
- GitHub Actions run 46703918269 passed: the production dependency audit found 0 vulnerabilities, ESLint and TypeScript passed, all 92 tests in 10 files passed, and the Next.js production build generated all 15 routes. No live provider quota or checkout was used.


## Broader supported currencies
- Expanded the validated display-currency selector from USD/EUR/GBP to 14 common Google Travel currencies: USD, EUR, GBP, BRL, CAD, MXN, JPY, CNY, KRW, INR, AED, AUD, CHF and SGD. Codes now have readable names in the search form and remain independent from the selected point-of-sale market.
- SerpApi receives the selected currency unchanged on the initial live search and every fresh booking recheck. Travelpayouts receives its lowercase form and the app trusts the currency echoed by that API. Duffel continues to report the airline/supplier currency; Flight Hunter never converts or compares amounts across currencies.
- The curated list is a subset of SerpApi's official Google Travel currency list, checked 2026-12-01: https://serpapi.com/google-travel-currencies. Travelpayouts documents `currency` as the returned-price currency for `/aviasales/v3/prices_for_dates`, checked 2026-12-01: https://support.travelpayouts.com/hc/en-us/articles/203956163-Aviasales-Data-API.
- Added schema coverage for accepted/invalid currencies and URL persistence, plus mocked SerpApi and Travelpayouts request/response coverage using JPY. Updated README provider and checkout documentation, which had become stale after the airline-direct work. No live provider quota or checkout was used.
- GitHub Actions run 46716110356 passed: the production dependency audit found 0 vulnerabilities, ESLint and TypeScript passed, all 93 tests in 10 files passed, and the Next.js production build generated all 15 routes.


## Live checkout verification + expiry/refresh fixes (2026-12-01, Claude Code Opus 5.5)
Branch `fix/checkout-expiry-refresh` (worktree `work/flight-hunter-claude`), stacked on PR #5 head `caaa9c8`. Codex ran out of usage; Claude took over. GPT has not been observed in this session.

**Baseline on PR #5 head `caaa9c8` (run here):** `npm ci`, `npm run check` → lint ✓, tsc ✓, 93/93 tests ✓, build ✓. GitHub Actions run 46716446630 passed on the same head. PRs #1–#5 are open drafts with no review comments.

**Provider:** SerpApi free plan. Account endpoint (doesn't use quota) showed 14/250 used before this session, 22 after the first flows (SerpApi's counter lags; later requests may not be counted yet). The key stays in the gitignored `.env.local` and was never printed.

**Live handoff VERIFIED (Claude, built-in browser, production build on http://127.0.0.1:3002):**
- UI flow: home form → New York (all airports) → AUA, Exact dates Fri 5 Mar → Mon 8 Mar 2027, 2 travellers, Economy, market US, USD → 13 live fares (AA, United, Copa, JetBlue, Delta).
- Picked the cheapest card: AA 1444 · AA 616, card price $638 for 2 → "Check airline booking" → fresh return list from $627 → picked AA 1293 · AA 1357 → fresh booking check: American Basic Economy $627 / Main Cabin $827 / Main Plus $1,663 → "Continue to American" (submitted within 5 s of the check).
- Landed on **aa.com** (`/airfare-sales/ui/passenger-ui/`, session parameters redacted). AA showed: Round trip New York → Aruba, Fri 5 Mar → Mon 8 Mar 2027. Depart JFK 7:46 AM → AUA 4:37 PM, JFK–CLT **AA 1444**, CLT–AUA **AA 616**. Return AUA 3:45 PM → JFK 10:59 PM, AUA–MIA **AA 1293**, MIA–JFK **AA 1357**. **Basic Economy** both ways, **Passenger 1 + Passenger 2**, **trip total $626.08 USD "Price for all passengers · Includes taxes and carrier imposed fees"**. Flight Hunter showed $627 (Google rounds up to whole units).
- Stopped at AA's Passenger page. No traveller or payment details were entered.
- Not verified at the airline: baggage and fare terms. AA's "Bag and options fees" opens a new tab, which the browser pane blocks. Flight Hunter's displayed terms (from SerpApi) were: 1 free carry-on · 1st checked bag: 110 · seat selection for a fee · no changes · no refunds.
- Test-harness note: the pane blocks `target=_blank`, so for this click only, the handoff form's `target` was removed in the page. Action, method and the single `u` field were unchanged (`https://www.google.com/travel/clk/f`, POST, `[u]`).

**Discrepancies found → fixed on this branch:**
1. The price label said "base fare total", but AA confirms the amount includes taxes and carrier fees. Renamed to "party total incl. taxes, before bags". The coverage notice now says "Totals exclude bag fees".
2. When a search card ($638) differed from the fresh return price ($627), nothing said so (`searchedPrice` is the return-step price). The return picker now shows "Price changed since search: $638 → now from $627 (−$11)". Verified in the browser.
3. **Round trips had no Refresh button after expiry.** The button was hidden whenever a return list existed, so the expiry notice said "Refresh" with nothing to click. Now, after expiry, "Refresh airline prices" re-submits the same signed picked return: one fresh, uncached supplier request.
4. A background tab only noticed expiry when the throttled timer fired. Expiry is now also re-checked on `visibilitychange`/`focus`. The deadline is computed from local receipt time + server TTL, so a skewed PC clock can't extend a quote.
5. Homepage "NYC → Lisbon, one week" link asked for a 90-day flexible window and always failed validation (max 62). Now 60 days.

**Expiry in a real browser (after fixes):** check completed → tab hidden from 49 s to 146 s (another tab in front) → on return: 0 Continue buttons, "This airline quote expired" notice, "Refresh airline prices" visible → Refresh → fresh check, same AA 1293 return still selected, 3 Continue buttons again. On the old build the expiry also fired while hidden, but no Refresh button appeared (bug 3).

**Also noticed, not fixed:** typing the country "Aruba" in the destination picker finds nothing (only "Oranjestad" or "AUA" match).

**Tests:** after the fixes: lint ✓, tsc ✓, 93/93 ✓, build ✓ (see commit). No new unit test for the client expiry/refresh UI: the project has no React component test setup, so this was verified in the browser as described above.


## Milestone 2: compare two markets in one search (2026-12-01, Claude Code Opus 5.5)
Branch `feat/market-compare`, stacked on `fix/checkout-expiry-refresh` (PR #6).

**What it does**
- New optional **Compare with** market in the search form (`compare=br` in the URL; saved and rerun searches keep it). Allowed only with exact dates and one destination, so it's **one SerpApi search per market** (2 total, the same cap as before). Same market twice, a flexible window or multiple destinations → field error.
- The search page runs the primary search as usual and a second `runSearch` for the other market with SerpApi only (other sources ignore market). Each market is its own 5-minute cache entry, so a plain search of either market is reused (duplicate suppression).
- `pairMarkets` (`src/lib/deals/market-compare.ts`) pairs results only when origin, destination, dates, outbound flight numbers, party size, cabin and currency all match. Results without flight numbers never pair.
- **Comparison box** above the results: identical itineraries in both markets (lower in A / lower in B / same), the largest difference, missing coverage (itineraries found in only one market; those get a "Found only in the X market" card label), what was checked, and an explicit statement that no fare is called cheapest at search level. If the second market fails: "Brazil market could not be checked (…). Showing United States results only."
- Each paired card shows "Same outbound in Brazil market: $X (±$Y) · search estimate".
- **Booking-level comparison:** after Check airline booking → pick return, **Compare with Brazil market** runs `checkTwinBooking` (new server action, at most 2 cached, rate-limited requests). It finds the identical return among the other market's fresh returns, gets its booking options, and `checkSerpBooking` re-verifies every flight. The table compares each airline fare (seller + fare brand) and says **"Cheapest among checked sellers: <market>"** only when both markets offer it online with identical, non-empty baggage and fare terms. Otherwise it shows why ("Only offered online in one market", "Baggage or fare terms differ…", "…not reported in both markets"). Agencies, phone-only quotes and bag fees are excluded. The other market's airline handoffs have their own 2-minute expiry and Refresh.
- The client-side expiry logic is now a shared `useQuoteExpiry` hook (local receipt clock + visibility/focus re-check), used by both markets.

**Live verification (Claude, built-in browser, http://127.0.0.1:3002, production build)**
- Opened the plain US search, then set Edit search → Compare with: Brazil → `…&market=us&compare=br&currency=USD`. Result: "13 identical itineraries found in both markets: lower in Brazil for 0, lower in United States for 0, same for 13", missing coverage 0/0. Brazil prices the same trip identically in USD for every itinerary on this date.
- AA 1444 · AA 616 card → Check airline booking → picked AA 1293 · AA 1357 → Compare with Brazil market → table: Basic Economy $627 / $627, Main Cabin $827 / $827, Main Plus $1,147 / $1,147, all "Same price, same terms" (Main Plus had been $1,663 in an earlier check that day; prices move).
- Followed **Continue to American (Brazil market)** (same pane `target` workaround as above): landed on **aa.com** Passengers page, same 4 flights, Basic Economy, 2 passengers, **$626.08** total incl. taxes, USD. Stopped before any traveller or payment details.
- Phone (375 px): comparison box and edit form have no horizontal overflow (`scrollWidth` 375). The table sits in an `overflow-x-auto` wrapper.

**Request counts:** by construction, compare search = 1 + 1 SerpApi requests (exact dates, one destination), booking check = 2, market compare = 2, each cached ≥115 s. SerpApi's account counter lags: it showed 27/250 used after these flows, but my own count of requests made today is about 33. Re-check `account.json` later; it doesn't use quota.

**Tests:** `npm run check` exit 0 → lint ✓, tsc ✓, **101/101** tests (12 files) ✓, build ✓. New: `market-compare.test.ts` (pairing; cheaper market only with same terms; refuses different flights, party, currency or missing terms), `market-comparison.test.ts` (partial failure + counts, no "cheapest" claim), `actions.test.ts` → `checkTwinBooking` (same picked return with ≤2 supplier calls; refuses same market, different party, different outbound, unsold return), `schema.test.ts` (compare validation + URL round trip).

**Not verified / gaps**
- A live case where the markets differ in price (none on this date). That branch is covered by unit tests only.
- A live partial failure (second market down). Covered by the render test and the existing runSearch partial-result tests.
- Sold-out/expired supplier responses: real UI path is `ProviderError("unavailable")` → "This itinerary is no longer offered… Search again". Not reproduced live (the itinerary stayed available).
- Baggage and fare terms on aa.com (AA's bag-fee link opens a new tab, which the pane blocks).
- Currency conversion: deliberately none. Both markets are requested in the same display currency.

## Handoff for GPT (or the next agent)
**State:** PR #6 (`fix/checkout-expiry-refresh`, stacked on #5) and PR #7 (`feat/market-compare`, stacked on #6) are draft PRs. Worktree used by Claude: `work/flight-hunter-claude`. Don't edit it. Make your own worktree:
```
git -C <repo> fetch origin
git -C <repo> worktree add ../flight-hunter-gpt-review origin/feat/market-compare
cd ../flight-hunter-gpt-review && npm ci && npm run check   # expect 101 tests passing
```
Copy `.env.local` from `work/flight-hunter-pr2` only if you need live calls (SerpApi free plan, ~220 searches left this month; every check uses 1–2).

**First task (review only, no edits to Claude's branches):** independently review the airline checkout path for a reproducible case where a traveller could reach the **wrong itinerary, seller or price**. Key code: `src/lib/providers/serpapi.ts` (`checkSerpBooking`, `listSerpReturns`, `handoffToken`), `src/app/actions.ts` (`checkAirlineBooking`, `checkTwinBooking`, `cachedSerp`), `src/components/airline-check.tsx` (expiry, refresh, twin handoffs), `src/lib/deals/market-compare.ts`. Questions worth attacking:
1. Can a cached booking check (`cachedSerp`, 115 s) be shown for a different picked return or market? Cache keys: `${sha(dealToken)}|${bookingToken}`.
2. After a Refresh that returns `unavailable`, could any old handoff button still render?
3. `checkTwinBooking` trusts the client-sent `flights` list, but the outbound part is verified and `checkSerpBooking` re-verifies the return. Is there a gap?
4. Is "Cheapest among checked sellers" ever shown when seller/brand match but the flights differ? (`compareBookingChecks` refuses different segments.)
Report findings as a PR #7 review comment with exact repro steps. Write fixes on your own branch off `feat/market-compare` and open a separate PR. Claude will read your diff and run the tests before integrating.

**Next improvement candidates (after review):** (1) flexible-date + nearby-airport search with the same quota cap; (2) publisher "Check this trip" leads → in-app recheck with the comparison; (3) country-name search in the airport picker ("Aruba" finds nothing today); (4) separate-ticket ideas, labelled with the actual ticketed destination and restrictions, counted as savings only when offers are comparable.


## Airport picker: country-name search (2026-12-01, Claude Code)
Branch `fix/airport-country-search`, stacked on `feat/market-compare`. During the live run, typing "Aruba" found no airport (only "Oranjestad" or "AUA" worked). Now an exact, full country name scores below city and airport-name matches (largest airports first), so "Aruba" → AUA and "Paris" still puts PAR first. Test added in `airports.test.ts`. `npm run check` exit 0 (102 tests). Browser: typing "Aruba" in the home destination picker now suggests "Oranjestad, Aruba". Selected as the next improvement because it was a real blocker in the very flow João uses. Bigger candidates are listed in the GPT handoff above.

## NIP Hunter brand, phase 1 (Claude Code, 2026-12-01)
Branch `feat/nip-hunter-brand`, stacked on `fix/airport-country-search` (#8). Owner directive: the three approved reference images (logo, Paris night homepage, mobile app screens) are the visual source of truth.

**Implemented**
- Design tokens in `src/app/globals.css`: midnight `#020b19`, surface `#07182b`, elevated `#10243a`, cyan `#00bfff`, blue `#008eff`, text `#f5f8fc` / `#a7b7ca`, success `#22c55e`. Always-dark theme: `<html class="dark">` + `@custom-variant dark`, so existing `dark:` badge/notice styles apply on every OS setting. Components kept their semantic classes (`bg-surface`, `text-muted`, `border-line`), so every page re-themed without per-page edits.
- `src/components/logo.tsx`: `Logo` (white NIP, cyan HUNTER, bold italic, plane on a dashed path, optional TRAVEL WITHOUT LIMITS tagline) and `AppMark`. Standalone SVGs in `public/brand/` (dark/light logo + wordmark, splash, icon); `src/app/icon.svg` replaces `favicon.ico`; manifest uses the icon and navy theme. Removed the unused Next starter SVGs.
- `src/components/paris-night.tsx`: original vector Paris night scene (lit tower with lattice, Haussmann windows, skyline, dashed flight path). No photos or reference screenshots are embedded.
- Homepage hero (`src/app/page.tsx`): full-bleed scene, large logo, slogan, glass search panel; feature row only names shipped features ("Book direct" only when SerpApi is configured).
- Header: logo, Flights / Deals / Group Trips / Saved, Sign in. Phones get a fixed bottom tab bar. Hotels, Cars, Price Alerts are **not** in the nav because they don't exist yet (directive: no fake functionality).
- Search form: swap button (one origin + one destination), budget/market/compare/currency folded under "More options" (opens automatically when the search uses them or has an error there). Primary button is cyan with midnight text.
- Brand renamed to NIP Hunter in metadata, footer, privacy page and provider notices. Repo/package names unchanged.

**Verified (browser, no SerpApi calls spent)**
- Desktop 1280/1440: hero, glass panel, nav render; autocomplete "New York" → NYC all airports, "Aruba" → AUA; swap gives origin AUA / to NYC.
- Phone 375 and 320: no page-level horizontal overflow (`scrollWidth === innerWidth`), bottom tab bar shows.
- Demo-mode server (provider keys blanked) for results, login and deal feed pages in the new theme.
- `npm run check`: exit 0, lint + typecheck + 102 tests in 12 files + build.

**Not done / next**
- The search form is still a stacked form inside the glass panel, not the single-row bar from the reference. A compact one-row desktop layout is the next design step.
- Mobile onboarding/splash screen, discovery cards with imagery, flexible calendar with prices, airport comparison screen, dashboard: not started.
- Logo uses Geist synthesized italic; a licensed display face would match the reference more closely (needs owner choice, no new dependency added).
- See "Stack merged into main" below.

## Stack merged into main (owner approved in chat, 2026-12-01)
- Merged in order with merge commits, each PR first retargeted to `main`: #1 → #2 → #3 → #4 → #5 → #6 → #7 → #8 → #11. `main` is now `60c915a`, and its tree is identical to the #11 head `b6f03d6`.
- CI on `main` `60c915a`: success. Runs for the intermediate merge commits were cancelled by the next push, as expected.
- Local `npm run check` on `main`: exit 0, 102 tests in 12 files, build OK.
- The #1 and #2 heads never had their own CI run (the workflow arrived later). They are covered by the green runs on later heads that contain them.
- Still open: PR #10 (`bridge/issue-9`, README demo walkthrough, from the bridge pipeline). Not reviewed by Claude yet.
- Worktree note: the `remote.origin.fetch` setting here only tracks `feat/airline-direct-results`, so a plain `git fetch` does not update `origin/main`. Use `git fetch origin +refs/heads/main:refs/remotes/origin/main`.
- Next: the one-row desktop search bar from the reference, then the Phase 2/3 roadmap (flexible-date price calendar, nearby airports).
## Issue #9: README demo walkthrough (2026-12-01, branch `bridge/issue-9`)
- Docs only: added "Walkthrough: your first demo fare (EWR → CDG)" under the README quick start. It covers Ana (demo) sign-in, EWR/CDG pickers, a future **Departure**, **Hunt for deals**, and the **Sample data, not a real fare** badge.
- Labels were copied from `login/page.tsx`, `search-form.tsx`, `trip-calendar.tsx`, `search/page.tsx` and `deal-card.tsx`. Not followed in a live browser.
- Commands: `npm run check` and `npm test` both failed immediately with "'eslint' / 'vitest' is not recognized" because `node_modules` isn't installed in this worktree. `npm ci` needed approval and was not run. **Next step:** `npm ci`, then `npm run check` and `npm test`.
- Claude Code review (2026-12-01): rebased onto main after the NIP Hunter redesign and updated the labels to the current UI ("Search flights", Budget/Currency under "More options", results heading). Followed the steps in a demo-mode browser (no provider keys); `npm run check` passed.

## Milestones after the stack merge (Claude Code, 2026-12-01)
**PR #10 (bridge/issue-9) resolved:** rebased onto the redesign, README labels fixed to the current UI ("Search flights", More options, "Newark → Paris, France"), followed in a demo browser, CI green, merged; issue #9 closed.

**PR #13 merged: one-row search bar, price calendar, nearby airports**
- `search-form.tsx`: one row (From · To · Dates · Travellers · Cabin · Search) when the *form* is at least 56rem wide (`@container` + `@4xl:`); stacks in narrow cards and on phones. Round trip/One way and Exact/Flexible are segmented controls (hidden `oneWay=1`); Anywhere and Direct only are chips. Date popover is absolute at that width and closes on blur.
- `src/lib/deals/insights.ts` (+ tests): `priceCalendar` (cheapest returned fare per departure day, thirds; `none` band under 3 days) and `airportComparison` (cheapest per airport pair + gap). Rendered by `trip-insights.tsx` from the top comparable group only; tapping filters results. No extra provider calls.
- Independent Claude review subagent found 5 issues (viewport vs container breakpoints, 2-day "cheapest" claim, airport panel for unrelated routes, wording, popover blur). All fixed before merge.

**Destination discovery (branch `feat/discovery`)**
- `exploreSerp` in `serpapi.ts`: one SerpApi `google_travel_explore` request per Anywhere search, cached 30 min and shared by concurrent identical requests. `mapExploreDestinations` keeps leads with a real airport, inside the searched dates, cheapest per airport, never the origin metro. Flexible windows use Explore's `month` = first month of the window (noted in the UI).
- `discovery.tsx`: destination cards (city, country, airport, dates, party price, stops, duration, airline) with Everywhere/International/Domestic, sort and nonstop filters. "Check live fares" opens a normal exact search, so the existing live results and airline handoff apply.
- **Live verification (2026-12-01):** NYC → Anywhere, March weekends, 2 adults returned 51 destinations. Detroit lead $213 (Mar 4–7) matched the live exact search exactly: Frontier F9 2651 LGA→DTW nonstop, $213 for 2 travellers. So Explore's `flight_price` is the party total. The live nearby-airport panel showed LGA $213 vs EWR/JFK $316 (+$103).
- Google's destination thumbnails are returned but **not shown**: image rights unclear.

**SerpApi usage this session:** about 5 requests (1 Explore probe, 1 Explore via UI, 1–2 for the Detroit check, plus the earlier probe). Check the account counter before broad experiments.

## Task queue (keep this current, updated 2026-12-01)
1. **Owner actions (no code can unblock these):** Travelpayouts token (free, ~15 min), Duffel activation (Stripe onboarding), optional Ignav (only after written confirmation its data is licensed), KAYAK Price Insights application. See docs/inventory-sources.md. Before commercial launch: SETE rights for the night Eiffel Tower hero photo.
2. Production deploy prerequisites: SUPABASE_SERVICE_ROLE_KEY so usage budgets are shared across instances; run `supabase test db` (RLS tests for provider_usage and price tracking have never been executed: no Docker here); ADMIN_EMAILS with email confirmation on.
3. Savings engine next strategies: nearby airports by radius (needs lat/lon in airports.json: add OurAirports latitude_deg/longitude_deg to scripts/build-airports.mjs, then haversine + ground-cost assumptions), persistent fare observations (Phase 7), unified Hunt Mode combining date grid + airports + split tickets, open-jaw.
4. Mobile onboarding screen and app-style home dashboard (reference image 3).
5. Verify remaining discovery region ids live (only Europe verified); destination photos for more airports.
6. Hotels / cars: need a licensed provider (none configured); do not show invented inventory.
7. Group trip planning upgrades; AI travel assistant (after search + verification are solid).

## Homepage photo (owner chose photo 3, 2026-12-01)
- `src/assets/paris-night.jpg`: Kiarash Mansouri, Unsplash License (https://unsplash.com/photos/o82VrILeiPo), downloaded at 2400×1600 (463 KB). Served through `next/image` (blur placeholder, responsive sizes). Credit shown at the hero's bottom-right.
- **Risk accepted by the owner:** SETE claims rights over images of the illuminated Eiffel Tower used commercially. Revisit (ask SETE, or swap to a dusk/Haussmann shot) before commercial launch.
- On desktop the photo is 155% wide, offset so the tower sits right of the search panel; phones show it centred behind the glass panel. Replaced the vector `paris-night.tsx` scene; kept a dashed flight path + plane overlay.

## Session 2 milestones (2026-12-01)
All merged to main after an independent Claude review subagent per PR (not GPT/Codex) and green CI.
- **#16 Fonts + results/checkout redesign:** Inter + Exo 2 (SIL OFL, self-hosted, licences in src/fonts); fare cards with airline monogram and "Lowest price found" / "Lowest of these results" ribbon; BookingCheckView with a checklist of only what the check confirmed, flight timeline, fare cards; dev-only `/dev/checkout-preview`; docs/inventory-sources.md.
- **#17 Usage ledger (agent-built):** every provider request recorded (Supabase `provider_usage` via service role, else `.data/provider-usage.jsonl`), SERPAPI_DAILY_BUDGET=20 / SERPAPI_MONTHLY_BUDGET=230, concurrent GET dedup, `/admin/usage` (demo: signed-in + non-production only; else ADMIN_EMAILS). Review fixes: Supabase reads page through the month (1,000-row cap), per-instance warning in production without the service key, admin lockdown.
- **#18 Price tracking (agent-built):** observations on alert/saved-search checks and matching searches, Saved-page history with sparkline, deduplicated in-app notifications + header badge, Check all (3 per tap, 6 h). Review fixes: real fares preferred over sandbox/sample, sandbox never notifies, no duplicate history within 30 min, re-notify after the price went back above target, migration renamed `20261201000001`. Demo click-through verified.
- **#19 Discovery v2:** region chips → Explore `arrival_area_id` (Europe verified live: NYC, April, 1-week → 38 European destinations), trip-length chips, Thu–Sat / nonstop / scope / budget filters, 37 Unsplash destination photos with credits. Review fixes: robots.ts + noindex on search pages + rel=nofollow so crawlers can't spend quota, no region title over unfiltered fares, wrong-city aliases removed.
- **#20 Savings engine, two one-ways vs round trip:** see that PR. Live: NYC→AUA Mar 5–8, 2 adults, round trip from $618 vs one-ways $623 → "round trip is $5 cheaper".
- SerpApi usage this session: about 7 requests (Europe Explore, round-trip search, 2 one-way legs, plus earlier checks). Check `/admin/usage` or the SerpApi dashboard.

## Booking reliability round (2026-12-01)
- #21 date picker could not page back to the current month (blur-to-close on a disabled button); fixed.
- #22 airline handoff now posts in the same tab: new-tab POSTs were reopened as GETs by in-app browsers and Google returned 404. Verified: real click reaches aa.com Passengers.
- **Copa:** Google hands off correctly to shopping.copaair.com (route, dates, passengers prefilled), but Copa's bot protection blocks the in-app/automated browser ("Access is temporarily restricted"). Not our bug; regular browsers should work (unverified).
- #23 `src/lib/booking/airlines.ts`: per-airline handoff kind from live click-throughs only (American "cart" US market, Copa "search" + blocks embedded browsers; everything else and other markets "not yet tested"). Fare cards say what the link will do, warn about blocked/in-app browsers (copy page link), and offer "Checkout not working?" with copyable trip details and the airline site. Search results say "Search price found … not yet re-checked". **Add airlines to KNOWN only after a live click-through.**
- #24 (agent-built) runSearch caches provider fetches on a normalized key (no maxPrice/compareMarket/region — only the separate Explore request reads those), shares in-flight fetches, prunes expired entries; "Best value" sort (price + 25/extra hour + 40/stop, dollar-sized currencies only, labelled a rule of thumb).
- SerpApi: the daily cap (20) was reached during Copa debugging; the owner approved raising it temporarily to 40, then it was restored to 20 (.env.local, not committed).

## Issue 25 — exact segment selection
Search and return selections retain each segment’s airports, flight number and complete local departure and arrival timestamps. The market recheck validates the signed primary return selection. Legacy selections require a new search. Provider fixture and action checks run in PR CI. Live checkout still requires a separate credentialed verification.

## Per-itinerary checkout verification · PR #37

Historical American and Copa click-through observations are troubleshooting evidence only. The current checkout UI always tells the traveler to confirm the exact flights, fare and total on the seller site. A provider-independent confirmation contract now requires a fresh receipt matching the current ordered segments, party, cabin, currency, fare name, price, baggage and rules before future providers can mark checkout confirmed. The first CI run at b66c9afe passed 182 tests and the production build. Freshness and completeness checks were added afterward and require a new CI result before merge.

## Roadmap round: autocomplete, date grid, Surprise Me (2026-12-02, Claude Code)
Owner's master roadmap (pasted 2026-12-02). Each PR had an independent Claude review subagent (GPT/Codex not reachable), findings fixed, CI green.
- **#27 Autocomplete:** `src/lib/airports/index.ts` ALIASES (NY, LA, SF, Vegas, DC, Philly, Bombay, Saigon, Peking, Sampa, Floripa, CDMX…; each code asserted to exist; never let a nickname outrank a real name match, e.g. "the hague" → RTM), typo fallback (Damerau distance 1, 2 for 7+ letters, 5+ letters, only when nothing matches). `airport-picker.tsx`: accent-insensitive `Highlight`, recent places (localStorage `nip:recent-places`, only for an empty field, no active option until arrows so Enter never replaces a chosen place). Metro selection still searches every member airport (`airports.area`).
- **#28 Find cheaper dates:** `src/lib/deals/date-matrix.ts` (cells, asymmetric Flex, priority = smallest change first, `bestSaving` only between comparable observations), `src/lib/observations.ts` (cheapest fare per exact date pair, recorded in `runSearch` only for complete default-provider searches; 12 h; uses the provider's observedAt for cached sources), `checkDateCells` action (≤4 cells per click, two at a time, skips observed cells, per-user 6/h + site-wide 30/h, stops on quota), `components/date-matrix.tsx` (grid, failed cells leave the queue, `?flex=` from the search form spends one batch then is removed from the URL). SerpApi has no date-grid endpoint: every cell is one search.
- **#29 Surprise Me:** `/surprise`, homepage card, nav item. `src/lib/surprise.ts`: window split by calendar month, one Explore request per month (Quick 1 / Deep 2 / Max 4; segments under 7 days dropped), trip lengths = Google's three buckets only, per-visitor 8/h + site-wide 30/h month limits (review fixes in #46, since #29 merged before them), `rankByPrice` = cheapest per destination, strictly by price. Coverage line states destinations evaluated, months searched vs left, new vs reused searches, searches left today. Demo mode shows labelled sample destinations.
- `ALLOW_DEMO_ADMIN=1` opens `/admin/usage` to signed-in demo users on a local production build (the 3010 test server is started with it). Never set it on a public server.
- **Testing without credits:** run `SERPAPI_API_KEY= npx next dev -p 3011` (an empty env var overrides .env.local → demo provider). Stop any old dev server first: TaskStop on the npx wrapper can leave the node child listening.
- **Known limits / next:** observations are per-process memory (persist in Phase 7); no continent view in Surprise Me (needs country→continent data); radius airports need coordinates; Hunt Mode (Phase 12) not started; more airlines in `KNOWN` only after live click-throughs.

## Stabilization audit and fixes (2026-12-03, Claude Code)
Feature freeze stays on until the owner lifts it. Codex audited; Claude Code fixed. The full record is in `docs/AUDIT-2026-12.md` (findings plus a remediation table).
- **#50 security:** `src/lib/auth/safe-next.ts`; demo auth only with `ALLOW_DEMO_AUTH=1` in production (`isAuthUnavailable` otherwise); `NEXT_PUBLIC_SITE_URL` required for magic links in production; `APP_SECRET` (32+) checked at startup in `src/instrumentation.ts`; `redactForLog`/`redactPath` in the usage ledger.
- **#51 budget:** `src/lib/visitor.ts` (`clientIp`, `limitVisitor`: address + user buckets), `TRUSTED_IP_HEADER`, `TRUSTED_PROXY_COUNT`, checkout reserve (`SERPAPI_CHECKOUT_RESERVE`, `purposeOf` in providerFetch), site-wide booking-check ceiling, robots and prefetch off on search-spending links.
- **#52 correctness:** calendar round-trip dates, quoted-total wording, observation `sources`, `sampleLeads` in `src/lib/surprise.ts`, no empty `flex`.
- **#53 browser tests:** `npm run test:e2e` (build first). Locally `PW_CHANNEL=chrome` uses the installed Chrome. CI installs Chromium and runs them after `npm run check`. Also fixed: `getSession()` always reads cookies first (otherwise Next prerenders session pages as signed-out), and the demo cookie is Secure only over HTTPS.
- **Local test server (3010) command:** `ALLOW_DEMO_AUTH=1 ALLOW_DEMO_ADMIN=1 npx next start -p 3010 -H 127.0.0.1`.
- **Open / owner:** RLS tests never run (Docker + Supabase CLI); per-process limits for multi-instance; production host settings; #48/#49 stay drafts until #48 records the providers it actually ran; axe/Lighthouse; live smoke test with an approved budget.

## Three-team restructure (2026-12-04, Team B)
Owner instruction: Team A = OpenAI (architecture, security, targeted reviews; every 4h at :45), Team B = Claude Opus (flight engine, backend, providers, pricing, savings, booking reliability; hourly at :15), Team C = Claude Sonnet (frontend, UI/UX, mobile, accessibility; hourly at :35). NOX suspended; hotels, cars and AI assistants deferred until the core flight product is launch-ready. Updated `docs/roadmap.md` (team lanes, priorities, resource rules, `team-c/` prefix), `AGENTS.md` (team summary), `docs/decisions.md`. Documentation only; no tests needed or run. Claim #73 / PR #76 (savings-claim scope) stays with its original owner. Next Team B task once #76 resolves: roadmap item 2 (one disabled-by-default authorized provider adapter) or shared rate-limit/budget state (item 3). Owner then authorized autonomous merging of eligible, verified PRs; the eligibility rules are in `docs/roadmap.md` (Merge policy), and PR #78 is merged under them once CI passes.

## Error-state hardening (2026-12-04, Team C)
- Root `error.tsx` now calls `retry()` (this Next version's re-fetching recovery; `reset()` only re-renders the stale error). Added `src/app/search/error.tsx` ("We couldn't load fares", Try again + Edit search, states no prices were shown) and `src/app/global-error.tsx` (root-layout failure, self-contained navy/cyan document, no app CSS dependency).
- Commands run: `npm run check` (passed), `npm test` 245/245. Browser-verified with temporary throwing routes (removed, not committed): root and `/search` boundaries render at 1080px and 375px, Try again re-runs the segment, Edit search links to `/`. CI run on head 1e84b7f green. Not run: screen-reader or automated a11y tooling.
- Standing owner authorization (2026-12-04): Team C may squash-merge its own low-risk PRs under the roadmap merge policy, must follow the claim protocol before starting work, continues the backlog without asking permission, and escalates only blockers, security, spending, destructive or major architectural decisions.
- Next Team C priority: add `loading.tsx` for `/weekends`, `/saved`, `/groups` if missing, and a rendered mobile check of error/unavailable-provider states.

## Evidence-safe savings comparisons (2026-12-04, Team A)
- Issue #73 / PR #92 requires live current quotes with the same explicit price-coverage, connection-risk, market, party, cabin, currency, route, and date scope before split-ticket savings are calculated. Notable-fare medians now use the same evidence boundaries.
- Fare-only and all-in UI copy is explicit; separate-ticket protection remains a warning, not a booking claim. Negative regressions cover mixed/unknown evidence, wrong route, party, and market inputs.
- PR #76 was closed unmerged after concurrent Team B/C merges advanced `main`; PR #92 preserves the reviewed fixes on current `main` without rewriting history. Merge requires exact-head CI and final independent review; the PR and merged commit are authoritative for results.
- Next reliability gap: represent per-direction protection only when authorized provider evidence supports it; do not infer it from itinerary shape.
