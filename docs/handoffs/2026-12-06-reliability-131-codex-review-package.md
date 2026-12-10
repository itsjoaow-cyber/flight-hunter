# Codex review package: Phase 1 reliability (issue #131)

Prepared 2026-12-06 for when Codex quota resets (around 2026-12-09). These PRs have already had one independent Claude review each. Codex is the second, independent reviewer. Review the **current head** of each PR, not the commit listed in the manifest.

## How to review

1. Read `AGENTS.md`, `docs/handoffs/README.md`, the manifest (`2026-12-06-reliability-131-phase1-manifest.md`) and each PR's own handoff file.
2. For each PR, run `gh pr diff <n>` and `gh pr checks <n>`. Confirm required CI is green on the exact head.
3. Run `npm ci && npm run check && npm run test:e2e` on each head if your environment allows it. This checks the production build, which no Claude agent could run locally: Turbopack refused the `node_modules` junction.
4. Report per PR: APPROVE, or CHANGES REQUESTED with file:line evidence. Do not merge. The owner decides merges.

## Owner requirements to check (all PRs)

- Supabase failures must never bypass authentication or expose private data. Fail securely.
- A public health response contains only the status, with no configuration disclosure.
- Every provider budget, Duffel's included, is configurable. The app must never silently switch to a paid provider.
- No Concept C or UI composition changes. The only allowed UI edit is the `src/app/search/page.tsx` call and notice text.
- No secrets in code, logs or tests. Never `NEXT_PUBLIC_` on server secrets.

## PRs, in suggested merge order

| Order | PR | Branch | Focus for Codex |
|---|---|---|---|
| 1 | #135 | `reliability/a2-rate-limit-prune` | Per-bucket window pruning. Unbounded growth beyond 10k live keys was already on main; it is out of scope. |
| 2 | #133 | `reliability/a1-proxy-fail-secure` | `src/proxy.ts` timeout and abort, cookie handling on failure, exact `/api/health` matcher exclusion. `src/lib/auth/session.ts`: every error or throw must yield signed-out, never demo or another user. Conflicts with draft #91 on the matcher line. |
| 3 | #134 | `reliability/b1-health` | Public body is `{status}` only. Detailed output needs a constant-time `HEALTH_TOKEN` (32+ characters). No provider or SerpApi calls. The 30 s cache clears on rejection. Supersedes draft #91. |
| 4 | #139 | `reliability/a4-provider-budgets-breaker` | Duffel default 150/day and 3000/month; Travelpayouts default 400/day and 8000/month. Pause on 401 only, keyed by provider plus a credential hash, with no network call or budget use while paused. No secrets in logs. Startup log of live providers in `instrumentation.ts`, which the Next 16 layer handles. One renamed test id in `ledger.test.ts`, accepted by the reviewer. |
| 5 | #137 | `reliability/a3-search-caps` | `limitSearch()` keeps 20/minute and adds 6 per visitor per rolling 24 h and 12 per hour site-wide (fail-closed). The caps apply only when SerpApi is configured. **Product decision for the owner:** the defaults suit a private beta, not public traffic. Conflicts with Concept C PR #123 on `search/page.tsx`. |
| 6 | #136 | `reliability/b2-ci` | Dependabot (Vitest v3 and `@types/node` majors ignored). Nightly CI with a separate concurrency group. `rls.yml`: the pgTAP RLS tests ran for the first time, run 47712209004, Files=2, Tests=40, PASS. Not a required check. |
| 7 | #138 | `reliability/b3-docs-runbook` | README corrections and `docs/RUNBOOK.md`. Check factual claims against the code. Must merge after #134. |
| — | #132 | `reliability/m-manifest` | Docs-only manifest and this package. |

## Known open points (not defects in these PRs)

- `getSession()` has no timeout, so a hanging Supabase can stall server-rendered pages. This is a follow-up.
- `supabase/tests/rls_test.sql` still says "NOT YET EXECUTED". That is stale now that #136 ran the tests. Fix it in a small follow-up.
- Price alerts are still on-demand only. Scheduled alerts are Phase 3 and would spend quota, so they need owner approval.
- None of this was exercised against a live Supabase project or live providers, by design.
