# Phase 2: shared progress manifest (2026-12-06, issue #145)

This is the live record for the owner-approved Phase 2 direction. Only the coordinator edits this file, on branch `phase2/m-manifest`. Each implementation PR keeps its own handoff file.

## Authority and limits

- **Approval.** The owner approved Phase 2 in chat on 2026-12-06. It is an exception to the Concept C-only directive for the items below. Any UI change must follow `docs/design/CONCEPT-C-MASTER.md`.
- **Not authorized yet:** purchases, activating paid APIs, enabling unattended or background searches, creating external accounts, and deployment.
- **Spending.** Infrastructure target is $6–10 a month. The planning maximum is $20 a month.
- **Gates for every PR:** an isolated branch, green CI, an independent Claude reviewer who did not write the patch, and regression tests for confirmed defects.

## Baseline

- Main `6dd0b1c` passed CI.
- The Phase 1 code head `3aa1eba` passed run 47714297732: 41 unit test files and 43/43 browser tests. Locally it passed 368 unit tests.
- RLS pgTAP: 40/40.

## Items

| # | Item | Owner | Branch / PR | Status |
| --- | --- | --- | --- | --- |
| 1 | Merge #144, the docs reconciliation, after review and green CI | coordinator | #144 | CI green; independent review in progress |
| 2 | Concept C visual verification and resolution of #123 | coordinator | #123 | Conflict with #137 resolved (`44817e2`); CI green; visual check pending |
| 3 | Defer major dependency upgrades; review minor ones | coordinator | #142 and #143 closed as deferred; #140 and #141 | Review of #140 and #141 in progress |
| 4 | Turn off the unlicensed Flight Deal RSS feed; keep the Deals page in its Concept C design | Team A | `phase2/a1-disable-flightdeal-rss` | In progress |
| 5 | Google price insights from existing SerpApi responses, with no extra requests | Team A | `phase2/a2-price-insights` | Pending, after A1 |
| 6–8 | International exceptional-deal discovery engine: cached vs live labels, direct airline links first, background runs opt-in and off by default, daily and monthly budgets | Team B | `phase2/b1-discovery-design`, then implementation PRs | Design doc in progress; implementation waits for design review |
| 9 | Railway deployment prep: Supabase, Resend, health monitoring, GitHub auto-deploy, rollback, spending safeguards | Team C | `phase2/c1-railway-config`, `phase2/c3-deploy-guide` | In progress |
| 10 | Supabase Free backup and recovery. The repo is public, so backups are encrypted, and nothing goes in logs. | Team C | `phase2/c2-keepalive-backup` | In progress |

## File ownership

- **Team A:**
  - `src/app/api/public-deals/*`
  - `src/components/public-deals-feed.tsx`
  - `src/app/public-deals/*`, copy and state only
  - `src/lib/providers/serpapi.ts`
  - additive fields in `src/lib/types.ts`
  - the new price-insights component and its one-place insertion
  - one entry in `docs/decisions.md`
- **Team B:**
  - `src/lib/discovery/*`
  - the new migration and its pgTAP test
  - the cron route
  - `.env.example`
  - wiring discovery data into the Deals page, after A1 merges
- **Team C:**
  - `railway.json`
  - `package.json`, `engines` field only
  - `.github/workflows/keepalive.yml` and `backup.yml`
  - `docs/DEPLOY-RAILWAY.md` and `docs/BACKUP-RECOVERY.md`
  - a link section in `docs/RUNBOOK.md`

**Expected conflicts.** These open Concept C PRs touch search, results and home files that Team A's insights insertion may also touch: #115, #122, #123, #128 and #130.

## Blockers and owner actions

Every external account, secret and billing step belongs to the owner. The step-by-step instructions are in `docs/DEPLOY-RAILWAY.md` and `docs/BACKUP-RECOVERY.md`, which Team C is writing.

## Interruption log

- **2026-12-06:** Agents were stopped at the usage limit and then resumed.
  - No partial work was pushed.
  - Team A's uncommitted A1 changes were kept in its worktree.
