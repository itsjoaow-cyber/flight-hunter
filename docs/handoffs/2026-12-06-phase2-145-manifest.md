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
| 1 | Merge #144, the docs reconciliation, after review and green CI | coordinator | #144 | **Merged** `33a036e` |
| 2 | Concept C visual verification and resolution of #123 | coordinator | #123 | **Closed**: failed visual check against the master (320px panel, missing pill nav, deal-feed table, calendar rail and aurora). Superseded by #128 and #130; issue #117 stays open |
| 3 | Defer major dependency upgrades; review minor ones | coordinator | #142 and #143 closed as deferred; #140 and #141 | Independent review recommends merging #140 and #141. Waiting for the owner's decision (#141 bumps Next to 16.5.0; check the destination photos) |
| 4 | Turn off the unlicensed Flight Deal RSS feed; keep the Deals page in its Concept C design | Team A | #147, #153 (remove the publisher lead path), #154 (flaky test fix) | **Merged** `ad925a6`, `e628b74`, `92fc301` |
| 5 | Google price insights from existing SerpApi responses, with no extra requests | Team A | #150 | **Merged** `42e8a21`; main CI green |
| 6–8 | International exceptional-deal discovery engine: cached vs live labels, direct airline links first, background runs opt-in and off by default, daily and monthly budgets | Team B | Design #148 (**merged** `5ead85e`); #155 B2 schema and RLS, #156 B3 background budgets, #157 B4 engine core | B2–B4 under independent review. B5 (run endpoint), B6 (Deals page wiring) and B7 (gated schedule) still to come |
| 9 | Railway deployment prep: Supabase, Resend, health monitoring, GitHub auto-deploy, rollback, spending safeguards | Team C | #149 (`railpack.json`; Railway's config-as-code is deprecated), #152 (`docs/DEPLOY-RAILWAY.md`) | **Merged** `d2a6bcb`, `3b4ad06` |
| 10 | Supabase Free backup and recovery. The repo is public, so backups are encrypted, and nothing goes in logs. | Team C | #151 (keepalive, weekly encrypted backup, `docs/BACKUP-RECOVERY.md`) | **Merged** `2471cf0`. Inactive until the owner adds the secrets |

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
  - `railpack.json` (replaces `railway.json`)
  - `package.json`, `engines` field only
  - `.github/workflows/keepalive.yml` and `backup.yml`
  - `docs/DEPLOY-RAILWAY.md` and `docs/BACKUP-RECOVERY.md`
  - a link section in `docs/RUNBOOK.md`

**Expected conflicts.** These open Concept C PRs touch search, results and home files that Team A's insights insertion may also touch: #115, #122, #123, #128 and #130.

## Blockers and owner actions

Every external account, secret and billing step belongs to the owner. The step-by-step instructions are in `docs/DEPLOY-RAILWAY.md` and `docs/BACKUP-RECOVERY.md`, both now merged.

## Interruption log

- **2026-12-06:** Agents were stopped at the usage limit and then resumed.
  - No partial work was pushed.
  - Team A's uncommitted A1 changes were kept in its worktree.
- **2026-12-06, review results:**
  - **#147, #150, #153 and #154:** approved by an independent reviewer and merged in dependency order after green CI.
  - **#151:** changes were requested. Restoring a dump of `storage.buckets_vectors` fails, so the dump now excludes `-x storage.buckets_vectors -x storage.vector_indexes`; the reviewer confirmed this against Supabase's backup docs. The database URL is now visible only to the steps that use it.
  - **#149 and #152:** approved with nits, fixed. `RAILPACK_NODE_VERSION=24` is required; billing is the greater of $5 and usage, with a hard cap of about $10.
  - **Main CI** at `42e8a21` passed.
