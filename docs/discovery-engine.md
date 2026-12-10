# Discovery engine: design (issue #145, Team B, Stage 1)

Status: **design only, revised after independent review (changes requested on #148).** This PR has no code, no provider calls and no schedule. The doc lives in `docs/` because `docs/design/` holds the Concept C references.

## 1. Goals and non-goals

**Goals**
- Find exceptional international round-trip fares from 1–2 configured origins to a configured list of international destinations.
- Generate candidates from authorized Travelpayouts cached data and judge them against our own non-personal history of cached prices.
- Recheck a capped number of candidates live through SerpApi before anything is called verified.
- Keep cached and live prices apart everywhere: storage, API, copy, timestamps and expiry.
- Background runs are opt-in and off by default. They have their own daily and monthly budgets, a kill switch and per-run caps. They never exceed provider budgets and never touch the SerpApi checkout reserve.
- Stay within Railway + Supabase Free and the $20/month cap.

**Non-goals**
- "Mistake fare" or "error fare" wording.
- New providers. Duffel is not used.
- Booking, alerts and email.
- A UI redesign. The Deals page reuses Concept C cards.
- Reading users' private data. `price_observations` is owner-only under RLS, and the engine never reads it.
- Enabling any unattended run in this phase.

**v1 scope**
- GitHub Actions is the only scheduler.
- 1–2 origins.
- No hard dependency on Team A's price-insights parsing.

## 2. Data sources and terms

| Source | Use | Terms and status |
|---|---|---|
| Travelpayouts Aviasales Data API, `GET /aviasales/v3/prices_for_dates` (already used in `travelpayouts.ts`) | Candidate generation and the cached-price history. One request per (origin, **destination**, month), `sorting=price`, `limit=100` passed explicitly. | The legacy docs (https://travelpayouts.github.io/slate/, read 2026-12-06) say the data "is transferred from the cache" and is "recommended to use them to generate static pages". Prices past `expires_at` should not be used. The docs list no Data API rate limit and no explicit storage or attribution rule. The "no automatic collection" rule applies to the separate Search API, which we do not use. **Unverified:** the v3 endpoint's own terms, its row limit, its 600 request limit, and whether v3 returns `expires_at`/`found_at`. The help center returns 403 to automated reads. Publishing cached cards waits for Q1. |
| Own history: `discovery_snapshots` (§4) | Route baselines | Our records of cached prices; no user data |
| SerpApi Google Flights (`serpapi.ts`) | Live recheck: **one** `google_flights` request per candidate | Owner-approved exception, quota-capped. Free plan: 250 searches/month. Starter: $25 for 1,000. Cached, errored and failed searches are not counted (https://serpapi.com/pricing, read 2026-12-06). |
| SerpApi `price_insights` (https://serpapi.com/google-flights-api) | Optional extra signal from the same recheck response | Parsed by Team A's `phase2/a2-price-insights`. Until that merges, insights are treated as absent. |

## 3. Pipeline

One run is one `POST /api/discovery/run` with body `{ "trigger": "scheduled" | "manual", "dryRun"?: boolean }`. The run's slot is its UTC date and hour (`2026-12-07T06`). Every step is bounded, and the first budget refusal ends that step.

1. **Preflight.** Any failed check records a `skipped` run with a fixed reason code and makes no provider call:
   - `DISCOVERY_ENABLED=1`
   - a valid token
   - `SUPABASE_SERVICE_ROLE_KEY` set (shared locks and budgets are required)
   - `TRAVELPAYOUTS_TOKEN` set
   - the lease acquired (§6)
   - for `scheduled` runs, no `ok` run already in this slot

   A dry run stops here and reports the planned requests and remaining budgets.
2. **Generate (cached).**
   - **Pairs:** the pairs come from `DISCOVERY_ORIGINS` × `DISCOVERY_DESTINATIONS`, where destinations are international airports only. Each run takes a fixed slice of the pair×month list chosen by the slot number, `floor(hours since the Unix epoch / 6)`, so consecutive runs rotate through the list and no cursor is stored. The slice is capped at `DISCOVERY_TP_REQUESTS_PER_RUN`.
   - **Why per destination:** querying per destination avoids the bias of origin-only queries, where `sorting=price` with truncation favours the cheapest, often domestic, rows.
   - **Truncation:** a response that returns exactly the row limit is marked `truncated`.
   - **Mapping:** rows are mapped with the existing `mapTpRow` (adults 1, economy, `cached`, `observed_price`, `fare_only`, connection `unknown`).
   - **Filter.** A row is kept only if all of these hold:
     - it has both actual airports
     - the airport countries differ
     - departure is at least 7 days ahead
     - the trip is 3–21 nights
     - `expires_at` has not passed, when present
   - Kept rows are inserted as snapshots tagged with `run_id`.
3. **Score.** A pure function in `src/lib/discovery/score.ts`.
   - **Comparable scope:** origin and destination airports, round trip, departure month, nights bucket (3–5 / 6–9 / 10–14 / 15–21), adults 1, economy, currency, market, `cached`, `fare_only`, and connection scope (`connectionProtectionScopeOf`). This reuses `compare.ts`.
   - **Baseline:** snapshots in scope from the last 60 days, **excluding the current run**. Each (date pair, UTC fetch day) collapses to its minimum price, so one busy day cannot dominate.
   - **Wording:** the baseline is described honestly as "the cheapest cached prices we recorded", not as typical fares.
   - **S1, history:** at least `DISCOVERY_MIN_HISTORY` (8) collapsed points from at least **5 distinct UTC days**, and cached price ≤ median × (1 − `DISCOVERY_DROP_PCT`/100), with the drop defaulting to 20.
   - **S3, cohort:** the same non-truncated response has at least 5 distinct date pairs in scope, and the cached price is at most 0.85 × their median. A truncated response gives no S3.
   - **Connection gate:** only nonstop-both-ways rows can be candidates, per the 2026-12-03 decision. Travelpayouts never proves connection protection.
   - **Selection:** candidates need S1 and S3 both. The top `DISCOVERY_CANDIDATES_PER_RUN` by S1 percent go to verification.
4. **Verify (live).**
   - **Request:** one `google_flights` request with the exact dates, adults 1, economy, currency, `gl` set to the market, and `stops=1` (nonstop).
   - **Match:** a nonstop itinerary between the same airports, in the same currency and party size.
   - **Outcome:**
     - `verified` if a match exists and live ≤ cached × 1.10
     - `stale` if a match exists above that
     - `not_found` if there is no match
     - Auth, budget or timeout errors stop verification for the rest of the run.
   - **What verification covers:** the outbound flight plus Google's cheapest return pairing (`priceIsEstimate: true`, shown as "from"). Copy therefore says "nonstop fare found for these dates", never a specific return.
   - **No booking requests:** the engine never sends `departure_token`/`booking_token` and never prefetches a seller handoff. Handoffs expire in 2 minutes, and those requests are checkout-classified.
5. **Decide.** All of these must hold:
   - **State:** `verified`.
   - **Signals:** S1 and S3. Both are cached-versus-cached-history checks.
   - **Live versus cached (v1):** live ≤ cached (`live_rule = le_cached`). Comparing the live price with the cached history (`le_history`) is deferred to the owner questions as a later option.
   - **Google insights:** if present for the live response, `price_level` must be `low`. If absent, there is no requirement.

   A deal that passes is marked `exceptional`. Verified deals that fail this step are published as plain "verified" without a badge. Cached-only candidates are published only if `DISCOVERY_PUBLISH_CACHED=1`, which defaults to **0** until Q1 is answered.
6. **Publish, expire and prune.**
   - **Publish:** deals are upserted by `scope_key` (idempotent).
   - **Verified display:** a verified state lasts `DISCOVERY_VERIFIED_TTL_MINUTES` (180) and then shows as "Last verified X h ago".
   - **Expiry:** a row's `expires_at` is the earliest of the Travelpayouts `expires_at`, departure − 3 days, and first seen + 72 h.
   - **Maintenance:** each run marks expired rows first and prunes snapshots older than 90 days at the end.

**The "below similar" rule.** AGENTS.md says `annotateNotable` is the only source of "below similar" badges. Discovery never uses that phrase. Its claim copy is produced by a sibling export, `historicalBaseline`, in `src/lib/deals/notable.ts`. The AGENTS.md amendment is Q3.

## 4. Data model (one migration and one pgTAP file)

| Table | Contents | Access |
|---|---|---|
| `discovery_snapshots` | `provider`, `origin`, `destination`, `depart_date`, `return_date`, `nights`, `adults`, `cabin`, `currency`, `market`, `price_coverage`, `connection_scope`, `stops`, `price`, `provider_expires_at`, `fetched_at`, `run_id`. Indexed on (`origin`, `destination`, `currency`, `market`, `fetched_at`). | RLS on, no policies; `revoke all from anon, authenticated` |
| `discovery_runs` | `id`, `trigger`, `slot`, `dry_run`, `started_at`, `finished_at`, `status` (`running`/`ok`/`partial`/`skipped`/`failed`), `reason` (fixed codes), `tp_requests`, `serp_requests`, `candidates`, `verified`, `published` | Service role only |
| `discovery_lease` | A single row: `holder`, `until` | Service role only |
| `discovery_deals` | `scope_key` (unique), route and dates, `adults`, `cabin`, `currency`, `market`, `stops`, `carrier`. Cached side: `cached_price`, `cached_fetched_at`, `cached_booking_url` (Aviasales with marker). Live side: `live_price`, `live_price_is_estimate`, `live_checked_at`, `google_price_level`, `google_typical_low`, `google_typical_high`. Signals: `history_points`, `history_days`, `history_median`, `cached_percent_below`, `live_rule` (`le_cached`/null). Also `status` (`cached`/`verified`/`stale`/`expired`), `exceptional`, `first_seen_at`, `updated_at`, `expires_at`. | `select` granted to `anon, authenticated` on these columns, with policy `using (published and status in ('cached','verified') and expires_at > now())`. The server-only `published` flag and `run_id` are not granted. No write grants. |

**RPCs.** `discovery_lease_acquire(p_holder uuid, p_ttl_seconds int)` and `discovery_lease_release(p_holder uuid)`. Both are `security invoker` with `search_path = ''`, and only `service_role` may execute them, following the `provider_budget_reserve` pattern.

**Store access.** `DataStore.listDiscoveryDeals()` is read-only and works for anonymous visitors through the publishable key and RLS. `MemoryStore` returns an empty list, so demo mode never shows fixtures as deals.

**Size.** About 12 requests × ≤100 rows × 4 runs/day is under 150k rows/month at roughly 200 B, about 30 MB/month. With 90-day retention that stays far below the Free tier's 500 MB.

## 5. Budgets and environment variables

All variables are server-only. With everything unset, nothing runs.

| Variable | Default | Meaning |
|---|---|---|
| `DISCOVERY_ENABLED` | `0` | Kill switch. Anything other than `1` makes the route return 404 and send nothing. |
| `DISCOVERY_RUN_TOKEN` | unset | At least 32 characters, compared timing-safe (the `health/token.ts` pattern). Unset or too short returns 404. |
| `DISCOVERY_ORIGINS` | empty | 1–2 IATA airports |
| `DISCOVERY_DESTINATIONS` | empty | Up to 20 international IATA airports |
| `DISCOVERY_MONTHS_AHEAD` | `2` | Months queried per pair |
| `DISCOVERY_TP_REQUESTS_PER_RUN` | `12` | Travelpayouts requests per run |
| `DISCOVERY_TP_DAILY_LIMIT` / `_MONTHLY_LIMIT` | `48` / `1000` | Discovery share of Travelpayouts. The provider budget defaults are 400/8000. |
| `DISCOVERY_CANDIDATES_PER_RUN` | `3` | Verifications per run |
| `DISCOVERY_VERIFY_DAILY_LIMIT` / `_MONTHLY_LIMIT` | `0` / `0` | SerpApi rechecks. At 0 there is no verification. |
| `DISCOVERY_PROVIDER_HEADROOM_PCT` | `50` | Share of each provider budget that background work never uses |
| `DISCOVERY_VERIFIED_TTL_MINUTES` | `180` | How long "verified" is shown |
| `DISCOVERY_MIN_HISTORY` / `DISCOVERY_DROP_PCT` | `8` / `20` | S1 thresholds (5 distinct days is fixed) |
| `DISCOVERY_CURRENCY` / `DISCOVERY_MARKET` | `USD` / `us` | Scope of every run |
| `DISCOVERY_PUBLISH_CACHED` | `0` | Publish cached-only candidates. Stays 0 until Q1 is answered. |

**Two grants per request.** Every engine request needs both:
1. **Engine counter.** `provider_budget_reserve` is reused unchanged with keys `bg_serpapi` and `bg_travelpayouts`. These names avoid confusion with the existing `discovery` request purpose. The counter is taken first and counts as spent even if grant 2 refuses.
2. **Provider budget.** `providerFetch(url, init, name, { purpose: "background" })` passes a new `RequestPurpose`, `"background"`.
   - **Ceiling:** the ledger computes `held = min(checkoutReserve, floor(limit / 4))` (the existing cap) and then `ceiling = max(0, limit − held − floor(limit × HEADROOM / 100))` for both the daily and the monthly limit. The RPC never sees a negative limit, and a ceiling of 0 always refuses.
   - **Token guard:** `providerFetch` **throws** if a `background` call carries `departure_token` or `booking_token`, so a background call can never be repurposed as checkout. A planned test covers this.

Background requests are logged in `provider_usage` like every other request.

**SerpApi quota math (1 request per verification)**
- **Free (provider budget 230/month, 20/day, reserve 4).**
  - Background ceiling: 230 − 4 − 115 = **111/month**, and 20 − 4 − 10 = **6/day**.
  - If background spends its full ceiling, travellers keep 14/day (10 searches + 4 booking checks) and 119/month.
  - Recommended once enabled: `DISCOVERY_VERIFY_MONTHLY_LIMIT=40`, `DISCOVERY_VERIFY_DAILY_LIMIT=2`.
- **Starter (set provider budget 950/month, 60/day).**
  - Background ceiling: 950 − 4 − 475 = 471/month and 60 − 4 − 30 = 26/day.
  - Recommended: 200/month and 8/day.
- **Travelpayouts:** 48 requests/day is 12% of the default 400/day budget.

## 6. Scheduling, manual runs and failure handling

**Scheduler.** GitHub Actions only in v1: `.github/workflows/discovery.yml`.
- **Triggers:** `schedule` (`17 */6 * * *`, body `{"trigger":"scheduled"}`) and `workflow_dispatch` (`manual`, with a dry-run input).
- **Guard:** every job requires `vars.DISCOVERY_SCHEDULE_ENABLED == 'true'`, which is unset by default. Together with `DISCOVERY_ENABLED` on Railway, that is a double opt-in.
- **Output:** the step saves the response to a file and writes only the fixed fields `status`, `reason`, `tp_requests`, `serp_requests`, `candidates`, `verified` and `published` to `$GITHUB_STEP_SUMMARY`. It never echoes the body or a URL. Any non-2xx status fails the job.
- **Caveats (documented, untested):** schedules run only on the default branch, can be delayed, and are auto-disabled after 60 days without repository activity.

**Manual runs.**
- **Admin page:** `/admin/usage` gains "Run now" and "Dry run" server actions (admin session via `ADMIN_EMAILS`).
- **Command line:** the owner can also `curl` the token endpoint from their own machine.

**Failure handling**
- **Overlap.** A 10-minute lease is taken with an atomic `update … where until < now()`. A second run returns `409` and is recorded as `skipped`/`lease_held`. The lease is released in `finally`.
- **Idempotency.** Scheduled runs are unique per slot; manual runs bypass the slot but not the lease. Deals are upserted by `scope_key`. No separate rate limit is needed beyond the lease and slot.
- **Budget refusal.** The step stops and the run ends `partial` with reason `budget_tp` or `budget_verify`. There are no retries.
- **Provider 401.** The existing auth pause makes calls fail at once. The run ends `partial`/`provider_auth`.
- **Partial Travelpayouts failures.** Successful requests are kept and failures are counted.
- **Crash.** Stale `running` rows older than the lease TTL are marked `failed`/`abandoned` by the next run.
- **Database unreachable.** The run fails closed with no provider call.

## 7. UI (Deals page; data wiring only, Concept C cards)

When there are no rows, the engine is disabled, or the app is in demo mode, Team A's paused state stays. Prices are never converted. "Direct" or "airline" never appears on cached cards or Aviasales links. The "Exceptional for this route" badge uses a **neutral** style: the warm accent is reserved for `annotateNotable` (`design-tokens.test.ts`, `concept-c.md`) unless Q3 is approved.

| State | Card copy (each time is an ISO `datetime` plus relative text) | Action |
|---|---|---|
| verified, within TTL | Live: "Nonstop fare found for these dates · from $405 · checked 14 min ago". Cached claim, kept separate: "Cached $398 recorded 3 h ago was 34% below the median of the cheapest cached prices we recorded on 12 days for EWR→LIS, May, 6–9 nights." Google, when present: "Google: low for this route · typical $520–$690". | "Check airline booking" opens our search prefilled with the itinerary. The existing user-initiated check shows "Book with airline" only for a seller-confirmed airline option, because the handoff lasts 2 minutes. |
| verified, past TTL | "Last verified 5 h ago · price may have changed", plus the cached claim as above | Same |
| cached (only if `DISCOVERY_PUBLISH_CACHED=1`) | "Cached price $398 · recorded 3 h ago · not yet verified · bags may cost extra", plus the cached claim | "Search live fares"; secondary "See on Aviasales" (affiliate) |

## 8. Observability and security

**Observability**
- **Health detail** (token view only): fixed strings for `discovery.enabled`, `last_run` (status, reason, age in minutes), percent used of `bg_serpapi` and `bg_travelpayouts`, and the published count.
- **Logs:** one line per run, `[discovery] run=<uuid> trigger=… slot=… status=… tp=n serp=n candidates=n verified=n published=n reason=…`. Never URLs, tokens or bodies.
- **Admin usage page:** the background counters and the last 10 runs.

**Security**
- **Token:** 32+ characters, Bearer header only, timing-safe comparison. A missing token, a short token, or a disabled engine all return 404, so the route reveals nothing.
- **RLS:** the internal tables are invisible to `anon` and `authenticated`. Deals are read-only, published rows and public columns only. Writes go through the service role only.
- **Request input:** only `trigger` and `dryRun`, both strictly validated. No URL or airport ever comes from the request (no SSRF).
- **No PII:** there is no user input and the engine reads no user tables.
- **Public repo:**
  - The token lives in Railway env and Actions secrets, and the URL is a repository variable.
  - The workflow runs on `schedule`/`workflow_dispatch` only, never `pull_request_target`.
  - The summary has a fixed shape.
  - No `NEXT_PUBLIC_*` additions, and `server-only` modules everywhere.

## 9. Tests and rollout

**Tests**
- **Unit (Vitest, fetch mocked; the provider-safety test asserts no network):**
  - scope key and nights bucket
  - international filter
  - per-(date pair, day) collapse
  - current-run exclusion
  - 5-day minimum
  - truncation disabling S3
  - the connection gate
  - the decide table: `le_cached` (live above cached → no badge), insights `low`/`typical`/`high`/absent
  - the verify matcher
  - TTL and expiry
  - config defaults off, bad values off
- **Ledger:**
  - background ceilings, including Free gives 111/6 and small limits clamp to 0 rather than going negative
  - the `background` + `booking_token`/`departure_token` throw
  - the `bg_*` counter refuses before any fetch
- **Route:** 404 when disabled or without a token, 401 on a bad token, 409 when the lease is held, scheduled slot dedupe, a dry run makes zero fetches, invalid `trigger` gives 400.
- **pgTAP:** anon reads only published, unexpired rows and public columns; writes are denied; internal tables are invisible; the lease is exclusive and reclaimable after expiry.
- **UI:** the copy for every state, the cached claim always paired with its own price and timestamp, `datetime` attributes, the neutral badge, and no "direct" wording on cached cards.

**Rollout.** Small Team B PRs, each needing green CI and an independent review. Nothing is enabled by any of them. Enabling is an owner action: set Railway env, then the repository variable.

| PR | Scope | Files |
|---|---|---|
| B2 (#155) | Storage, RLS, lease RPCs, pgTAP, public `listDiscoveryDeals` | `supabase/migrations/20261207000000_discovery.sql`, `supabase/tests/discovery_test.sql`, `src/lib/discovery/{types,visibility}.ts`, `src/lib/store/{discovery,public}.ts`, `DataStore`/`policy.ts`, README migration list |
| B3 (#156, merged) | `background` purpose, `bg_*` budgets, ceiling clamp, booking-reference guard | `src/lib/usage/ledger.ts`, `src/lib/providers/types.ts` |
| B4 (#157) | Engine core with injected I/O: config, plan, snapshots, scoring, verification decision, publish/expire, run | `src/lib/discovery/{config,model,plan,snapshots,score,verify,publish,run}.ts` |
| B5 | Run endpoint: token, kill switch, lease and slot, dry run, server-only I/O wiring, `.env.example`, RUNBOOK section | `src/app/api/discovery/run/route.ts`, `src/lib/discovery/` I/O modules (`import "server-only"`), `.env.example` |
| B6 | Deals page data and card states (honest cached vs live labels) | `src/app/public-deals/page.tsx` and a card component |
| B7 | Guarded workflow (schedule present, job skipped unless the repo variable is set), health detail | `.github/workflows/discovery.yml`, `src/lib/health/*` (coordinate with Team C) |

## 10. Owner questions

1. **Travelpayouts terms.** Does Travelpayouts allow storing cached prices for baselines and showing them publicly with an Aviasales link? Is attribution required? Until you answer, `DISCOVERY_PUBLISH_CACHED=0`.
2. **Cached-only cards.** After Q1, should cached-only "not yet verified" cards be published?
3. **Claim-source rule.** May the AGENTS.md rule be amended so that `src/lib/deals/notable.ts` (`annotateNotable` and `historicalBaseline`) is the single source of savings claims, and may the Exceptional badge use the warm accent?
4. **Plan and schedule.** Which SerpApi plan should the quota target: Free, or Starter at $25/month, which is above the $20 infrastructure cap? Do you approve GitHub Actions at 4 runs/day once enabled?
5. **Live-versus-history rule (later option).** May a verified deal also count as exceptional when the live price is above the cached price but still at least the drop below the cached-history median (`le_history`)? v1 uses `le_cached` only.
6. **Initial scope.** Which origins (1–2), destination list (up to 20), currency and market should v1 start with?

**Answered by engineering, recorded for review**
- **Nonstop only.** Travelpayouts cannot prove connection protection, and the 2026-12-03 decision withholds trusted highlights when protection is unknown.
- **"Check airline booking" on Deals cards.** Airline handoffs last 2 minutes and must be started by the user, so the card cannot say "Book with airline".
- **User data.** Users' tracked-price history never feeds baselines.
