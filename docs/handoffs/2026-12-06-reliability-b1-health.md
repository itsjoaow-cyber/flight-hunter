# Health endpoint with minimal public body (2026-12-06, Reliability Team B, issue #131, branch `reliability/b1-health`)

- **Problem:** no readiness probe for an uptime monitor or host. Draft PR #91 (issue #90) wrote a config-only `/api/health`, but it returns check names and config hints publicly. Phase 1 (#131) needs a public body with only a status, plus a token-gated detailed view.
- **Change:** `GET /api/health` and `HEAD /api/health`.
  - Public (no, wrong or short token, or detail disabled): `{ "status": "ok" | "degraded" | "unavailable" }` only. Computed from configuration alone: no ledger, database or provider work. 200 for ok and degraded, 503 for unavailable. `Cache-Control: no-store`. HEAD returns the same status code with no body.
  - Detailed: needs `Authorization: Bearer <HEALTH_TOKEN>`. The comparison hashes both sides with SHA-256 and uses `crypto.timingSafeEqual` on the equal-length digests. If `HEALTH_TOKEN` is unset or under 32 characters, detail is off. The body adds fixed-string checks (`app_secret`, `site_url`, `auth`, `shared_store`, `providers` count, `usage_ledger` readable or unavailable) and whole-percent daily and monthly budget use per real provider, via `usageLedger().load()`/`summary()` and `budgetFor`. Values are `"unlimited"` with no budget and `"unavailable"` when the ledger can't be read. The ledger read has a 2 s timeout, and any error maps to `"unavailable"` with no error text. Results are cached for 30 s.
  - Files: `src/app/api/health/route.ts`, `src/lib/health/readiness.ts` (config checks, adapted with credit from #91), `src/lib/health/token.ts`, `src/lib/health/respond.ts`, plus tests `readiness.test.ts`, `token.test.ts`, `respond.test.ts`.
- **Decisions/assumptions:**
  - Never calls flight providers or the SerpApi account endpoint. `providerStatus()` only checks whether credentials are present.
  - Detailed `status` also counts the ledger check, so a ledger outage shows as `degraded` there. The public status can't see it, because the public path never touches the ledger (deliberate: cheap probes).
  - Detail may name env variables (for example "APP_SECRET is missing or too short") and provider ids. It never includes values, keys, URLs, hostnames or emails, and a test seeds fake secrets to check this.
  - `src/proxy.ts` is **not** edited. Rel-Team A's `reliability/a1-proxy-fail-secure` removes `/api/health` from the proxy matcher. Until it merges, the auth proxy still runs on this path (cookie refresh only), which works but costs a Supabase auth call per probe when Supabase is configured.
  - `HEALTH_TOKEN` belongs in `.env.example`, which Team A owns. Documentation follows in B3 (`reliability/b3-docs-runbook`).
- **Commands run (actual results):**
  - `npm run lint`: passed.
  - `npx tsc --noEmit`: 7 errors, all in `e2e/a11y.spec.ts`. These are the known local-only errors (`@axe-core/playwright` is not installed in this checkout). No others.
  - `npx vitest run`: 36 files, 318 tests passed. Baseline was 33 files and 297 tests; this adds 3 files and 21 tests.
  - `npm run build`: failed for an environment reason. Turbopack reported `Could not find the Next.js package (next/package.json)` because `node_modules` in this worktree is a junction outside the filesystem root. CI builds from a real install.
- **Not run / known gaps:** Playwright (not run by instruction). No e2e test was added. `#91`'s e2e assertion on `checks` no longer applies, since the public body has none.
- **Review/merge requirements:** green CI on the exact head plus an independent review by an agent that did not write this. Do not merge until both. Supersedes draft #91, which should be closed with credit after this merges.
- **Next steps:** (1) Independent review. (2) Merge after Team A's proxy matcher exclusion, or in either order: the two are independent. (3) Close #91. (4) Owner sets `HEALTH_TOKEN` (32+ random characters) on the host and points an uptime monitor at the public URL.

## Review follow-up (2026-12-06, independent Claude review: approve with nits)
- **Cache rejection fixed:** `createHealthHandler` cached the detailed promise, so one rejection (for example `budgetFor` throwing) would have failed every authorized request for 30 s. A rejected entry is now dropped and the next authorized request recomputes. A test proves the second call inside the window succeeds.
- **New tests:** the route-level `HEAD` export (200, `no-store`, empty body), and a check that public GETs (no, wrong or short token) and HEAD never call the ledger factory or `budgetFor`.
- **Commands run (actual):**
  - `npm run lint`: passed.
  - `npx tsc --noEmit`: 7 errors, all the known ones in `e2e/a11y.spec.ts`.
  - `npx vitest run`: 36 files, 321 tests passed. Health tests went from 21 to 24.
  - Build: not re-run. It previously failed locally only because of the `node_modules` junction.
