# Discovery engine: design (issue #145, Team B, Stage 1)

Status: **design only, awaiting independent review.** No code, no provider calls, no schedules in this PR. This document is in `docs/`, not `docs/design/`, which holds the Concept C references.

## 1. Goals and non-goals

**Goals**
- Find exceptional international round-trip fares from a few configured origins. Candidates come from authorized Travelpayouts cached data and are judged against our own non-personal price history.
- Recheck a capped number of candidates live through SerpApi (Google Flights) before calling anything verified.
- Keep cached prices and verified live fares apart at every step: storage, API, labels, timestamps and expiry.
- Background runs are opt-in and off by default. They have their own daily and monthly budgets, a kill switch and per-run caps. They never exceed provider budgets and never use the SerpApi checkout reserve.
- Runs on Railway plus Supabase Free with no new paid service.

**Non-goals**
- "Mistake fare" or "error fare" claims. That wording is banned.
- New providers. Duffel stays untouched unless separately approved.
- Booking, payments, alerts and emails. No UI redesign: the Deals page reuses Concept C cards.
- Reading users' private data. `price_observations` belongs to its owners under RLS and the engine never reads it (§10).
- Enabling any unattended run in this phase.

## 2. Data sources and terms

| Source | Use | Terms (status) |
|---|---|---|
| Travelpayouts Aviasales Data API, `GET /aviasales/v3/prices_for_dates` (already in `travelpayouts.ts`) | Candidate generation: `origin` set, no `destination`, one month per request, `sorting=price`, `limit=100` | The legacy docs (https://travelpayouts.github.io/slate/, read 2026-12-06) say the data "is transferred from the cache" and is "recommended to use them to generate static pages". They say a price past its `expires_at` should not be used. They set no Data API rate limit and no explicit storage or attribution rule. The "no automatic collection" and "user-initiated" rules apply to the separate **Search API**, which we do not use. **Unverified:** the v3 endpoint's own terms, its 600 limit (`docs/inventory-sources.md`), and the `expires_at`/`found_at` fields in v3 responses. The help center (support.travelpayouts.com) returns 403 to automated reads. The owner should confirm in the Travelpayouts dashboard that storing snapshots for baselines and publishing them on a public page is allowed (§12 Q1). |
| Own history: new `discovery_snapshots` table (§4) | Route baselines | Our own records of cached prices, with no user data |
| SerpApi Google Flights (`serpapi.ts`) | Live recheck: one `google_flights` request per candidate | Owner-approved exception, quota-capped. Free plan is 250 searches/month, Starter is $25 for 1,000. "Cached, errored, and failed searches are not" counted (https://serpapi.com/pricing, read 2026-12-06). |
| SerpApi `price_insights` (`lowest_price`, `price_level`, `typical_price_range`, `price_history`; https://serpapi.com/google-flights-api) | Second, independent signal from the same recheck response, at no extra cost | Parsing lands with Team A's `phase2/a2-price-insights`. Discovery depends on it and does not parse it separately. |
| Duffel | Not used. It may become an optional verifier later, only if configured and owner-approved. | — |

## 3. Pipeline

Each run is one `POST /api/discovery/run`. Every step is bounded, and the run stops early on the first budget refusal.

1. **Preflight.** Every check must pass, otherwise the run ends with a recorded `skipped` reason and makes no provider call:
   - `DISCOVERY_ENABLED=1`
   - a valid token
   - `SUPABASE_SERVICE_ROLE_KEY` set (shared locks and budgets are required; there is no per-instance mode)
   - `TRAVELPAYOUTS_TOKEN` configured
   - the run lease acquired (§7)
   - the discovery Travelpayouts budget not exhausted
2. **Generate (cached).**
   - Origins in `DISCOVERY_ORIGINS` take turns across runs, with the cursor stored on the run row. Each origin is queried for months 1 to `DISCOVERY_MONTHS_AHEAD`, at most `DISCOVERY_TP_REQUESTS_PER_RUN` requests in total.
   - Rows go through the existing `mapTpRow` (adults = 1, economy, `cached`, `observed_price`, `fare_only`, connection `unknown`).
   - Rows are kept only if they meet all of these:
     - both actual airports present
     - airport **countries differ** (`airports.json` field 5)
     - departure ≥ today + 7 days
     - 3–21 nights
     - `expires_at` not passed, when present
   - Every kept row becomes a `discovery_snapshots` row, which builds the baseline.
3. **Score** (pure function, `src/lib/discovery/score.ts`).
   - **Comparable scope:** origin airport, destination airport, round trip, departure month, nights bucket (3–5 / 6–9 / 10–14 / 15–21), adults 1, economy, currency, market, `dataKind=cached`, `priceCoverage=fare_only` and connection scope (`connectionProtectionScopeOf`). This reuses `compare.ts`, so prices are never compared across scopes.
   - **S1, history:** at least `DISCOVERY_MIN_HISTORY` (8) snapshots in scope over the last 60 days, from at least 3 distinct UTC days, and price ≤ median × (1 − `DISCOVERY_DROP_PCT`/100). The drop defaults to 20%.
   - **S3, cohort:** in the same response, at least 5 rows share route, month and nights bucket, and price ≤ cohort median × 0.85. This is the `annotateNotable` threshold.
   - **Connection gate:** Travelpayouts never proves connection protection. Following the 2026-12-03 decision, only **nonstop both ways** (`transfers = return_transfers = 0`) can be scored as exceptional. Connecting fares are still stored as history (§12 Q3).
   - Candidates need S1 and S3 both. They are ranked by S1 percent below the median, and the top `DISCOVERY_CANDIDATES_PER_RUN` go on to verification.
4. **Verify (live, L1).** For each candidate, while both the discovery verify budget and the SerpApi background allowance (§5) have room:
   - **Request:** one `google_flights` request with the exact dates, adults 1, economy, the currency, `gl` = market and `stops=1` (nonstop).
   - **Match:** a nonstop itinerary with the same origin and destination airports, in the same currency and party size.
   - **Outcome:**
     - `verified`: a match whose live price is ≤ cached × 1.10.
     - `stale`: a match that costs more than that. The cached card is not published.
     - `not_found`: no match.
     - Auth, budget or timeout errors end verification for the rest of the run.
   - **Live price wording:** round-trip live prices are Google's cheapest pairing for that outbound (`priceIsEstimate: true`), so they display as "from".
   - **No handoff prefetch:** the engine never fetches `booking_token` or a seller handoff. Seller handoffs expire in 2 minutes (`BOOKING_HANDOFF_TTL_MS`), so they cannot be prefetched usefully. Doing so would also spend checkout-classified requests from the reserve. Direct airline links come from the existing user-initiated booking check (§8).
5. **Decide "exceptional".** All of these must hold:
   - S1 and S3 (both cached-vs-cached)
   - `verified`
   - Google insights are absent, or `price_level` is `low` and the live price is ≤ the low end of `typical_price_range`
   - `price_level = high` always rejects

   Unverified candidates that pass S1 and S3 may be published as cached-only, controlled by `DISCOVERY_PUBLISH_CACHED` (default 1 once the engine is enabled; §12 Q2).
6. **Publish and expire.**
   - Each candidate is upserted into `discovery_deals` by `scope_key` (idempotent).
   - A verified state lasts until `live_checked_at` + `DISCOVERY_VERIFIED_TTL_MINUTES` (180). After that the card downgrades to "Last verified X h ago".
   - A row expires at the earliest of: the Travelpayouts `expires_at`, departure − 3 days, or first seen + 72 h. A row with no fresh snapshot in 72 h also expires.
   - Every run marks expired rows first. RLS hides them anyway.

**The "below similar" rule.** AGENTS.md says `annotateNotable` is the only source of "below similar" badges. Discovery never uses that phrase. Its claims are produced in `src/lib/deals/notable.ts` as a sibling export (`historicalBaseline`) with distinct copy, e.g. "34% below the 60-day median of 12 cached prices we recorded for this route and month". The AGENTS.md rule needs a one-line amendment naming that module as the single source of all savings claims (§12 Q4).

## 4. Data model (one migration, `supabase/migrations/2026120700000x_discovery.sql`)

| Table | Contents | Access |
|---|---|---|
| `discovery_snapshots` | `id`, `provider`, `origin`, `destination`, `depart_date`, `return_date`, `nights`, `adults`, `cabin`, `currency`, `market`, `price_coverage`, `connection_scope`, `stops`, `price`, `provider_expires_at`, `fetched_at`, `run_id`. Index on (`origin`, `destination`, `currency`, `market`, `fetched_at`). Retention 90 days; prune 1% of calls, as `rate_limits` does. | RLS on, no policies, `revoke all from anon, authenticated` |
| `discovery_runs` | `id`, `trigger` (`schedule`/`manual`/`dry_run`), `slot` (UTC hour), `started_at`, `finished_at`, `status` (`running`/`ok`/`partial`/`skipped`/`failed`), `reason` (fixed codes), `tp_requests`, `serp_requests`, `candidates`, `verified`, `published`, `origin_cursor` | Service role only |
| `discovery_lease` | A single row: `holder uuid`, `until timestamptz` | Service role only |
| `discovery_deals` | `id`, `scope_key` (unique), route and dates, `adults`, `cabin`, `currency`, `market`, `stops`, `carrier`. Cached side: `cached_price`, `cached_fetched_at`, `cached_booking_url` (Aviasales with marker). Live side: `live_price`, `live_price_is_estimate`, `live_checked_at`, `live_expires_at`, `live_price_coverage`, `google_price_level`, `google_typical_low`, `google_typical_high`. Signals: `history_n`, `history_median`, `percent_below`, `cohort_n`. Also `status` (`cached`/`verified`/`stale`/`expired`), `first_seen_at`, `updated_at`, `expires_at`, `run_id` | `select` for `anon, authenticated` on the public columns only (not `run_id`), with policy `using (status in ('cached','verified') and expires_at > now())`. No insert, update or delete grants. |

The RPCs are `discovery_lease_acquire(p_holder uuid, p_ttl_seconds int) returns boolean` and `discovery_lease_release(p_holder uuid)`. Both are `security invoker` with `search_path = ''`, executable by `service_role` only. They follow the same pattern as `provider_budget_reserve`.

Rows contain no personal data. Storage estimate: 6 requests × ≤100 rows × 4 runs/day ≈ 72k snapshot rows/month at about 200 B each, so roughly 15 MB/month. With 90-day retention that is far below the Free tier's 500 MB.

## 5. Budgets and environment variables

All variables are server-only. With every variable unset, nothing runs.

| Variable | Default | Meaning |
|---|---|---|
| `DISCOVERY_ENABLED` | `0` | Kill switch. Anything other than `1` means off: the route returns 404 and no provider call is made. |
| `DISCOVERY_RUN_TOKEN` | unset | At least 32 characters. Unset or too short disables the route (404). Compared timing-safe, reusing the `health/token.ts` pattern. |
| `DISCOVERY_ORIGINS` | empty | Up to 5 IATA airports, e.g. `EWR,JFK`. Empty means nothing to do. |
| `DISCOVERY_MONTHS_AHEAD` | `3` | Months queried per origin |
| `DISCOVERY_TP_REQUESTS_PER_RUN` | `6` | Per-run Travelpayouts cap |
| `DISCOVERY_TP_DAILY_LIMIT` / `_MONTHLY_LIMIT` | `24` / `500` | Discovery share of Travelpayouts. The provider budget defaults are 400/8000. |
| `DISCOVERY_CANDIDATES_PER_RUN` | `3` | Most candidates verified per run |
| `DISCOVERY_VERIFY_DAILY_LIMIT` / `_MONTHLY_LIMIT` | `0` / `0` | SerpApi rechecks. At 0 there is no live verification and only cached cards are produced. |
| `DISCOVERY_PROVIDER_HEADROOM_PCT` | `50` | Background requests stop once provider usage reaches this share of the provider budget, so user searches always keep the rest. |
| `DISCOVERY_VERIFIED_TTL_MINUTES` | `180` | How long "verified" is shown |
| `DISCOVERY_MIN_HISTORY` / `DISCOVERY_DROP_PCT` | `8` / `20` | S1 thresholds |
| `DISCOVERY_CURRENCY` / `DISCOVERY_MARKET` | `USD` / `us` | Scope of every run |
| `DISCOVERY_PUBLISH_CACHED` | `1` | Publish cached-only candidates that pass S1 and S3 |

**How the budgets interact.** Every engine request needs two independent grants:
1. **Discovery counter.** `provider_budget_reserve` is reused unchanged with provider keys `discovery_serpapi` and `discovery_travelpayouts` and the `DISCOVERY_*` limits. The slot is taken first and counts as spent even if step 2 refuses, which errs toward spending less.
2. **Provider budget.** `providerFetch` gains an optional `purpose` argument. The engine passes a new `RequestPurpose` value, `"background"`, and `purposeOf` can never upgrade it to `checkout`. For `background`, the ledger holds back `checkoutReserve(provider) + floor(limit × HEADROOM%)` from both the daily and the monthly limit.

Discovery therefore never touches the checkout reserve, never takes more than half of a provider budget, and can never exceed it. Usage is still logged in `provider_usage`, so the admin view and the health view count it. The auth pause in `providerFetch` applies unchanged.

**Quota math (SerpApi, 1 request per verification)**
- **Free (250/month).** Keep `SERPAPI_MONTHLY_BUDGET=230` and daily 20 with reserve 4. Background stops at 50%: 115/month and 10/day. Recommended setting: `DISCOVERY_VERIFY_MONTHLY_LIMIT=40` and `DAILY_LIMIT=2`, which is about 40 verifications/month. That leaves at least 186 requests/month and 18/day for users and booking checks.
- **Starter (1,000/month).** Set `SERPAPI_MONTHLY_BUDGET=950` and daily 60. Recommended setting: `DISCOVERY_VERIFY_MONTHLY_LIMIT=200` and daily 8, which is about 200 verifications/month with at least 750 left for users.
- **Travelpayouts.** 24 requests/day (4 runs × 6) is 6% of the default 400/day budget.

## 6. Scheduling and manual runs

Two options are designed. Both are off by default.

- **A. GitHub Actions (recommended).**
  - **Workflow:** `.github/workflows/discovery.yml` with `on: schedule` (cron `17 */6 * * *`) plus `workflow_dispatch`.
  - **Guard:** every job is guarded by `if: vars.DISCOVERY_SCHEDULE_ENABLED == 'true'`, a repository variable that is unset by default.
  - **Call:** one step: `curl -fsS -X POST -H "Authorization: Bearer ${{ secrets.DISCOVERY_RUN_TOKEN }}" "${{ vars.DISCOVERY_URL }}/api/discovery/run"`. It prints only the run's fixed-shape summary.
  - **Why recommended:** no cost on a public repo, a manual "Run workflow" button, a double opt-in (repository variable plus `DISCOVERY_ENABLED` on Railway), and secrets are never exposed to fork PRs.
  - **Caveats (documented behavior, not tested here):** schedules run only on the default branch, can be delayed, and are auto-disabled after 60 days without repository activity.
- **B. Railway cron service.**
  - **Setup:** a second Railway service with a cron schedule runs `node scripts/discovery-trigger.mjs`, which POSTs to the app's private URL with the token.
  - **Pros:** it lives in the same platform.
  - **Cons:** it is a second service on the bill (small but nonzero), the schedule sits in the Railway UI, and the minimum interval and billing for cron services are **unverified**.
- **Manual.**
  - **Admin page:** `/admin/usage` gets a "Run discovery now" server action (admin session via `ADMIN_EMAILS`) and a "Dry run" action. A dry run makes no provider call and reports the planned requests and remaining budgets.
  - **Command line:** the token endpoint can also be called with `curl` from the owner's machine.

## 7. Failure handling

- **Overlap.** `discovery_lease_acquire` takes a 10-minute lease with an atomic `update … where until < now()`. A second run gets `409 lease_held` and is recorded as `skipped`. The lease is released in `finally`, and an expired lease is reclaimed.
- **Idempotency.** One scheduled run per UTC hour `slot`: a repeat in a slot that already finished `ok` is skipped. Manual runs bypass the slot but not the lease. Deal upserts are keyed by `scope_key`, and snapshots carry `run_id`.
- **Rate limiting.** The route allows one call per 5 minutes through `rate_limit_hit('discovery-run', …)` and fails closed.
- **Budget exhausted.** The step stops and the run ends `partial` with reason `budget_tp` or `budget_verify`. No retries within the run.
- **Provider auth pause (401).** The existing pause makes calls fail at once. The run ends `partial`/`provider_auth` and the health detail shows it.
- **Timeouts and partial Travelpayouts failure.** Successful months are kept and failed ones are counted. Snapshots from a partial response are still valid history.
- **Crash mid-run.** The row stays `running`. The next run marks stale `running` rows (older than the lease TTL) as `failed`/`abandoned`.
- **Database unreachable.** The run fails closed with no provider call, because budgets cannot be checked.

## 8. UI (Deals page; data wiring only, Concept C cards)

When there are no rows, the engine is disabled, or the app is in demo mode, Team A's paused state stays. Demo mode never shows fixtures as real deals. Otherwise a server component reads `discovery_deals` through a new read-only `DataStore.listDiscoveryDeals()` method, following the AGENTS.md rule that data access goes through `DataStore`. `SupabaseStore` relies on RLS, which limits reads to published rows. `MemoryStore` returns an empty list.

| State | Card copy (each with an ISO `datetime` and a relative time) | Primary action |
|---|---|---|
| `verified`, within TTL | "Verified live fare · from $412 · checked 14 min ago" plus Google's "Low for this route · typical $520–$690" when present, plus the S1 claim | "Check airline booking": opens our search prefilled with the exact itinerary. The existing user-initiated booking check then shows "Book with airline" only for a seller-confirmed airline option (2-min handoff). |
| `verified`, past TTL | "Last verified 5 h ago · price may have changed" | Same |
| `cached` | "Cached price $398 · recorded 3 h ago · not yet verified · bags may cost extra", plus the S1 claim | "Search live fares" (our search) and a secondary "See on Aviasales" (affiliate, never labeled airline or direct) |

"Direct" or "airline" never appears on cached cards or OTA links. Prices are never converted. A single "exceptional" badge reads "Exceptional for this route", never "mistake fare".

## 9. Observability

- **Health detail** (token view only). A `discovery` block with fixed strings: `enabled` (on/off), `last_run` (status, reason code, age in minutes), budget use in percent for `discovery_serpapi` and `discovery_travelpayouts`, and the number of published deals. The public health status is unchanged.
- **Logs.** One line per run: `[discovery] run=<uuid> trigger=… status=… tp=n serp=n candidates=n verified=n published=n reason=…`. Never URLs, tokens or response bodies.
- **Admin usage page.** The discovery counters next to the provider budgets, plus the last 10 runs.

## 10. Security review

- **Token.** At least 32 characters, timing-safe comparison, sent only as a Bearer header (never in a URL). A missing or short token returns 404, the same as disabled, so the route's existence leaks nothing. Rotate it like `HEALTH_TOKEN`.
- **RLS.** Snapshots, runs and the lease are invisible to `anon` and `authenticated`. Deals are read-only, published rows only, and public columns only. All writes go through the service role. RPCs are `service_role`-only and `security invoker`.
- **No PII.** The engine has no user input and reads no user tables. Aggregating owners' private `price_observations`, even anonymously, needs an owner decision (§12 Q5).
- **Public repo.**
  - Nothing secret is committed: the token lives in Railway env and GitHub Actions secrets, and `DISCOVERY_URL` is a variable.
  - The workflow runs on `schedule`/`workflow_dispatch` only, never `pull_request_target`.
  - It prints no response bodies.
- **SSRF and abuse.** The route takes no URL or origin from the request. All parameters come from env, and the dry-run flag is the only input.
- **Secrets.** Only `server-only` modules use them. There is no `NEXT_PUBLIC_*` addition.

## 11. Tests and rollout

**Tests**
- **Unit tests (Vitest, fetch mocked; the provider-safety test asserts no network):**
  - scope key and nights bucket
  - international filter
  - S1, S3 and the connection gate
  - the exceptional decision table, including `price_level=high` → reject
  - the verify matcher, with tolerance and `not_found`
  - expiry and TTL downgrade
  - config parsing (defaults off; bad values become 0 or off)
- **Ledger:** `background` holds the reserve plus headroom, `background` is never upgraded to checkout, the discovery counter is refused before the provider is called, and the provider budget is never exceeded.
- **Route:** 404 when disabled or without a token, 401 on a bad token, 409 when the lease is held, dry run makes zero fetches, 429 when rate limited.
- **pgTAP** (`supabase/tests/discovery_test.sql`):
  - anon sees only published, unexpired rows and public columns
  - writes are denied
  - service-only tables are invisible
  - the lease is exclusive and reclaimable
- **UI:** card copy for every state, `datetime` attributes, and no "direct" wording on cached cards.

**Rollout** (small PRs; Team B files unless noted). Each PR needs green CI and an independent reviewer.

| PR | Scope | Files |
|---|---|---|
| B2 | Pure scoring, scope and config, plus tests | `src/lib/discovery/{config,scope,score}.ts`, `historicalBaseline` in `src/lib/deals/notable.ts`, AGENTS.md one-line amendment |
| B3 | Migration and pgTAP | `supabase/migrations/…_discovery.sql`, `supabase/tests/discovery_test.sql`, README migration list |
| B4 | `background` purpose and headroom | `src/lib/usage/ledger.ts`, `src/lib/providers/types.ts` (shared; coordinate with Team A's a2) |
| B5 | Generate, verify and run orchestration, route, env | `src/lib/discovery/{generate,verify,run,store}.ts`, `src/app/api/discovery/run/route.ts`, `.env.example`, RUNBOOK section. Depends on B2–B4 and Team A's a2. |
| B6 | Deals page data and card states | `src/app/public-deals/page.tsx` and a discovery card component, after Team A's a1 merges |
| B7 | Health detail, admin run and dry run, workflow file (schedule guarded, variable unset) | `src/lib/health/*`, `src/app/admin/usage/*`, `.github/workflows/discovery.yml` (coordinate with Team C, which owns new workflow files) |

Nothing is enabled by these PRs. Enabling the engine is an owner action: set the env vars on Railway, then the repository variable.

## 12. Open questions for the owner

1. **Travelpayouts terms.** Confirm in your dashboard or with support that storing cached prices for baselines and showing them publicly with the Aviasales link is allowed, and whether an attribution line is required.
2. **Cached-only cards.** Publish cached-only "not yet verified" cards, or show verified cards only (`DISCOVERY_PUBLISH_CACHED=0`)?
3. **Connecting fares.** Is "nonstop only" acceptable for exceptional deals? Travelpayouts cannot prove connection protection.
4. **Claim-source rule.** Approve amending the AGENTS.md rule so that `src/lib/deals/notable.ts` (both `annotateNotable` and `historicalBaseline`) is the single source of savings claims.
5. **User data.** Should anonymized aggregates of users' tracked-price history ever feed baselines? The default is no.
6. **Card action.** Is it acceptable that a Deals card offers "Check airline booking" rather than "Book with airline", because airline handoffs expire in 2 minutes and must be user-initiated?
7. **Plan and schedule.** Which SerpApi plan should the quota target (Free, or Starter at $25/month, which is above the $20 infrastructure cap)? Do you approve GitHub Actions as the scheduler, at 4 runs/day once enabled?
8. **Origins and currency.** Initial origins and currency, e.g. `EWR,JFK` in USD with market `us`?
