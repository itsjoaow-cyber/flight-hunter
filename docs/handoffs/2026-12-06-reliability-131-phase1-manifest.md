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

| Branch | Team | Files | Status | PR | CI | Review |
| --- | --- | --- | --- | --- | --- | --- |
| `reliability/a1-proxy-fail-secure` | A | `src/proxy.ts`, `src/lib/auth/session.ts`, new tests | In progress | | | |
| `reliability/a2-rate-limit-prune` | A | `src/lib/rate-limit.ts`, new test | In progress | | | |
| `reliability/a3-search-caps` | A | `src/lib/visitor.ts`, one line in `search/page.tsx`, `.env.example` | In progress | | | |
| `reliability/a4-provider-budgets-breaker` | A | `ledger.ts`, `providers/types.ts`, `instrumentation.ts`, `.env.example`, new tests | In progress | | | |
| `reliability/b1-health` | B | `src/app/api/health/*`, `src/lib/health/*` | In progress | | | |
| `reliability/b2-ci` | B | `.github/dependabot.yml`, `ci.yml` `on:` only, `rls.yml` | In progress | | | |
| `reliability/b3-docs-runbook` | B | `README.md`, `docs/RUNBOOK.md` | In progress | | | |

**Overlaps with open PRs (not edited by us).**
- #91: health, `src/proxy.ts`, `src/proxy.test.ts`. We supersede it.
- #84: `providers/index.ts`. We avoid that file.
- #103: `ci.yml` steps. We only touch `on:`.
- #123 and #115: `search/page.tsx`. We change one line.
- **Shared file:** A3 and A4 both edit `.env.example`, which may need a trivial merge-order fix.

## Blockers

- RLS pgTAP tests need Docker and the Supabase CLI. B2 runs them in GitHub Actions only, never locally.

## Next actions

1. Teams A and B open their PRs.
2. Independent Claude reviewers review each PR. Fixes go back to the authoring team.
3. Confirm green CI on each exact head.
4. Write the Codex review package.
5. Ask the owner before merging.
