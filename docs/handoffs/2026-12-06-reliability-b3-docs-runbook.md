# README fixes and operations runbook (2026-12-06, Reliability Team B, issue #131, branch `reliability/b3-docs-runbook`)

- **Problem:** the README was out of date in four places:
  - Supabase setup said to paste only `init.sql`, but there are 6 migrations.
  - It said the service-role key is not needed. `src/lib/rate-limit.ts` (`sharedClient`) and `src/lib/usage/ledger.ts` (`usageLedger`) use it server-side for shared rate limits and provider budgets.
  - It said rate limits are in memory only.
  - It didn't say that `NEXT_PUBLIC_*` values are frozen at build time.

  There was also no operations guide for an owner who mostly monitors.
- **Change:**
  - `README.md` (surgical edits):
    - New env rows for `SUPABASE_SERVICE_ROLE_KEY`, budgets plus the agreed #131 variable names, and `HEALTH_TOKEN`.
    - A build-time vs runtime note, citing `node_modules/next/dist/docs/01-app/02-guides/environment-variables.md` and the CSP read in `next.config.ts`.
    - An `/api/health` paragraph.
    - Supabase setup now lists all 6 migrations and says to set the service-role key server-side.
    - Rate-limit and deployment lines corrected, and the pgTAP status updated.
  - New `docs/RUNBOOK.md`, covering:
    - prerequisites;
    - secrets handling (node crypto generation for `APP_SECRET` and `HEALTH_TOKEN`);
    - local start (demo, and local production with `ALLOW_DEMO_AUTH`);
    - hosting on Vercel + Supabase vs a Windows PC (Cloudflare Tunnel, NSSM or Task Scheduler, power settings), each with needed vs optional;
    - monitoring;
    - troubleshooting table;
    - recovery;
    - what can never be automated;
    - known limitations.
- **Decisions/assumptions:**
  - Features from other #131 PRs are marked "after #131 merges": search caps, auth pause, `[provider:<id>]` logs, the fail-secure signed-out state, and the proxy skipping `/api/health`. The health endpoint itself is B1 (#134), and the RLS workflow is B2 (#136).
  - Variable names follow what was agreed with Team A. Team A owns `.env.example`, which this PR does not touch.
  - The budget-reset guidance is based on `20261204000001_provider_budget.sql`: counters re-seed from `provider_usage`, so deleting counter rows doesn't help. The runbook advises raising the env budget instead, and never deleting usage rows.
- **Commands run (actual results):** see the PR body (`npm run lint`, `npx tsc --noEmit`, `npx vitest run`). Docs only.
- **Not run / known gaps:**
  - The runbook's Windows hosting steps (NSSM, Task Scheduler, cloudflared) were not executed here.
  - Vercel steps were not exercised, since deployment is out of scope.
- **Review/merge requirements:** green CI plus an independent review. Do not merge until both. Merge after B1 (#134), so the README doesn't describe an endpoint that isn't there yet. B2 and Team A's PRs can land in either order, because the "after #131 merges" wording covers the gap.
- **Next steps:** after all #131 PRs merge, remove the "after #131 merges" qualifiers and update the RLS status from the first CI run of `rls.yml`.

## Review follow-up (2026-12-06, independent Claude review: changes requested)
- **RLS wording:** README (Supabase setup step 5, Tests block) and RUNBOOK (Known limitations) now say the tests pass in #136's workflow (run 47712209004, 40/40) and run weekly once #136 merges. That result is as reported by the reviewer; I did not open the run log.
- **Health is marked as depending on #134:** the README `HEALTH_TOKEN` row, the Health check paragraph and the Deployment line say "after #134 merges", and the RUNBOOK intro says the same. The PR body states that #138 merges after #134.
- **RUNBOOK secrets:** removed the unsupported claim that agents are instructed never to read `.env.local`. It is now advice: don't paste or share it, since it is gitignored.
- **RUNBOOK degraded causes:** added "sign-in unavailable" (production, no Supabase, no demo opt-in) and non-https `NEXT_PUBLIC_SITE_URL`, matching `src/lib/health/readiness.ts` in #134.
- **Nits:**
  - Rotating `APP_SECRET` also invalidates `checkout-selection` and `serp-return` handoff tokens (checked in `src/app/actions.ts`), so anyone mid-booking restarts the check.
  - The README Deployment line now says only `NEXT_PUBLIC_*` values must be present at build time, and that server-only secrets belong in the runtime environment.
- **Commands run (actual):**
  - `npm run lint`: passed.
  - `npx tsc --noEmit`: 7 errors, all the known ones in `e2e/a11y.spec.ts`.
  - `npx vitest run`: 33 files, 297 tests passed.
