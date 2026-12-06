# Phase 1 reliability: shared progress manifest (2026-12-06, issue #131)

The live record for the owner-approved Phase 1 reliability work. Only the coordinator edits this file, on branch `reliability/m-manifest`. Each implementation PR keeps its own handoff file.

## Scope and authority

- **Approval.** The owner approved Phase 1 in chat on 2026-12-06 at about 17:40 ET. This is an exception to the Concept C-only directive in `AGENTS.md`.
- **No UI work.** No Concept C or UI composition files change, except one call site in `src/app/search/page.tsx`.
- **Not authorized without a separate owner approval:** installing software, provisioning infrastructure, live provider credits, deployment, billing changes, and merging.
- **Review.** Codex is unavailable until about 2026-12-09. Independent review is done by Claude reviewer agents that did not write the patch. A Codex review package is in `2026-12-06-reliability-131-codex-review-package.md` and will be added once the PRs exist.

## Baseline (verified)

| Item | Result |
| --- | --- |
| Remote main | `6206677` "Enforce Concept C as sole design authority (#126)". CI on main is green. |
| Lint | Pass |
| Unit tests | 33 files, **297 passed**. The 212 quoted in the earlier audit was from a stale local copy of `main` at `931246b`, 29 commits behind. |
| Typecheck (local) | Only failure: `e2e/a11y.spec.ts`, because `@axe-core/playwright` is not installed in this checkout. This is a local environment gap, not a regression; CI installs it. |
| Playwright / build | Not run locally at baseline; CI runs both. |

## Re-verified findings on current main

| Finding | Status on `6206677` | Owner |
| --- | --- | --- |
| Proxy `??` hides the anon key; `getUser()` is unguarded | Still open | A1 |
| `rateLimitLocal` prunes with the caller's window | Still open (it is now the fallback and local limiter) | A2 |
| One visitor can use up the daily paid-search budget | Still open | A3 |
| Duffel and Travelpayouts have no default budget; revoked keys keep being called | Still open | A4 |
| No health endpoint | Draft #91 exists, but it exposes check details publicly | B1 (supersedes, credited) |
| `global-error.tsx` missing | **Already fixed on main** | dropped |
| Shared limits and budgets across instances | **Already on main** (#81, #87) | dropped |
| README: wrong migration instructions and service-role key advice | Still open | B3 |
| No Dependabot, nightly CI, or RLS execution | Still open | B2 |

## Branch ownership

| Branch | Team | PR | Head | Required CI | Independent Claude review | Unit suite on branch |
| --- | --- | --- | --- | --- | --- | --- |
| `reliability/a1-proxy-fail-secure` | A | #133 | `bb350fa` | green | APPROVE (nit: wrapper timer not cleared) | 35 files / 312 |
| `reliability/a2-rate-limit-prune` | A | #135 | `ad85b19` | green | APPROVE | 34 / 299 |
| `reliability/a3-search-caps` | A | #137 | `ec063c8` | green | APPROVE (owner decision on defaults) | 34 / 306 |
| `reliability/a4-provider-budgets-breaker` | A | #139 | `5927304` | running at time of writing | APPROVE | 34 / 318 |
| `reliability/b1-health` | B | #134 | `7683d91` | green | APPROVE | 36 / 321 |
| `reliability/b2-ci` | B | #136 | `df63d4b` | green, plus pgTAP 40/40 | APPROVE WITH NITS (concurrency line accepted by coordinator) | 33 / 297 |
| `reliability/b3-docs-runbook` | B | #138 | runbook nit pending | green at `20e31f8` | APPROVE | 33 / 297 |

**Merged trial (reviewer):** #137 and #139 together pass 35 files / 327 with no conflicts.

**Regression tests.** Each confirmed defect has a test that failed before its fix and passes after:
- A1: 8 failing before, then 13/13, then 2 more on follow-up.
- A2: 2.
- A3: 8, then 2 more on follow-up.
- A4: 14, then 2 more on follow-up.

**Local gaps.**
- `npm run build` fails locally on every branch because Turbopack won't follow the `node_modules` junction. CI's build is the real check, and it passed on every head above.
- Playwright was not run locally. CI runs it.

**Overlaps with open PRs (not edited by us).**
- #91: health, `src/proxy.ts`, `src/proxy.test.ts`. We supersede it.
- #84: `providers/index.ts`. We avoid that file.
- #103: `ci.yml` steps. We only touch `on:`.
- #123 and #115: `search/page.tsx`. We change one line.
- **Shared file:** A3 and A4 both edit `.env.example`, which may need a trivial merge-order fix.

## Merged (owner approved in chat, 2026-12-06)

The owner approved merging. Every PR was squash-merged in this order. Each had green required CI on its head and an independent Claude review:

| PR | Merge commit |
| --- | --- |
| #135 | `b7ceba9` |
| #133 | `e95ab6c` |
| #134 | `94d97d8` |
| #139 | `4daed3f` |
| #137 | `26abda0` |
| #136 | `3c74256` |
| #138 | `3aa1eba` |

**Checks on merged main `3aa1eba`, run locally:**
- lint: pass;
- typecheck: no errors apart from the known local-only `e2e/a11y.spec.ts`;
- unit tests: 41 files, **368 passed** (baseline 297).

Main CI for `3aa1eba` is recorded in issue #131. CI runs for the intermediate merge commits were cancelled, as expected under the `main` concurrency group.

**Codex review now happens after merge.** Use the Codex review package. Any findings go in new follow-up PRs.

## Blockers

- RLS pgTAP tests need Docker and the Supabase CLI. B2 runs them in GitHub Actions only, never locally.

## Next actions

1. **Owner decisions:**
   - approve merges in the suggested order (see the Codex review package);
   - confirm the #137 cap defaults (6 per visitor per 24 h, 12 per hour site-wide), which suit a private beta only.
2. **Merge-order conflicts:**
   - #133 and draft #91 both edit the `src/proxy.ts` matcher. #91 is superseded by #134; recommend closing it.
   - #137 and Concept C PR #123 both edit `src/app/search/page.tsx`. Whichever merges second reconciles.
3. **Codex second review** after the quota resets, using `2026-12-06-reliability-131-codex-review-package.md`.
4. **Follow-ups:**
   - `getSession()` timeout.
   - Remove the stale "NOT YET EXECUTED" line in `rls_test.sql`.
   - Declare a minimum Node version in `package.json` (A1 uses `AbortSignal.any`, which needs Node 20.3 or later).
   - Phase 2 (accounts and deploy) and Phase 3 (scheduled alerts) need owner approval.
