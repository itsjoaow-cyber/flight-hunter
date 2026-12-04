# NIP Hunter engineering roadmap

**Version:** 2026-12-03  
**Repository baseline:** `main` at `f85af85310e8f4bedb61ea80fbb4f0b47fdd1afb` (PR #70)

This is the shared coordination index for Team A and Team B. It stays short. Code, migrations, CI, provider responses, and linked evidence documents are authoritative; this page is not proof that a feature is live.

## Source-of-truth order

1. Merged code and migrations on `main`.
2. Required CI results and reproducible test output for the exact commit.
3. Current official provider documentation and authorized live responses.
4. [Security and release audit](AUDIT-2026-12.md) and [provider evidence](inventory-sources.md).
5. [HANDOFF](../HANDOFF.md) for current-state summary and chronological history.
6. Issues, PR descriptions, and this roadmap for coordination only.

If a summary conflicts with code or evidence, correct the summary in a focused PR.

## Team lanes

| Team | Primary lane | Shared obligations |
| --- | --- | --- |
| Team A | Product roadmap, public fare providers, booking reliability, backend, infrastructure, release readiness | Security, tests, evidence integrity, review |
| Team B | UI/UX, NIP Intelligence, discovery, hotels/cars, group travel | Security, tests, evidence integrity, review |

Lanes are flexible, not ownership locks. Never take over another team's active PR branch. Pick a nonoverlapping task or coordinate in the claim issue.

## Active claims

| Owner | Issue | Scope and affected files | Acceptance criteria | Claimed (ET) | Status |
| --- | --- | --- | --- | --- | --- |
| — | — | No active claim at this snapshot | — | — | — |

A claim must name the owner, affected files, acceptance criteria, and timestamp before editing. Use a `team-a/` or `team-b/` branch. Claims expire when their issue closes; refresh an unchanged claim after 24 hours or mark it blocked. A stale claim is not permission to overwrite work—inspect branches and PRs first. Move completed evidence to the table below and close the issue. Use issue comments for parallel status; avoid concurrent edits to this file.

## Verified completed milestones

| Evidence | Result |
| --- | --- |
| [PR #60](https://github.com/itsjoaow-cyber/flight-hunter/pull/60) | Connection-protection evidence contract |
| [PR #62](https://github.com/itsjoaow-cyber/flight-hunter/pull/62) | Rendered connection-risk regression coverage |
| [PR #64](https://github.com/itsjoaow-cyber/flight-hunter/pull/64) | Current Ignav/LetsFG activation boundaries |
| [PR #66](https://github.com/itsjoaow-cyber/flight-hunter/pull/66) | Fare-only/all-in/unknown price coverage contract |
| [PR #69](https://github.com/itsjoaow-cyber/flight-hunter/pull/69) | Reconciled authoritative handoff |
| [PR #70](https://github.com/itsjoaow-cyber/flight-hunter/pull/70) | Price coverage preserved through tracking and flexible dates; merged commit passed lint, TypeScript, 235 unit tests, production build, 15/15 browser tests, and production audit with zero vulnerabilities |
| [Issue #73](https://github.com/itsjoaow-cyber/flight-hunter/issues/73) / [PR #76](https://github.com/itsjoaow-cyber/flight-hunter/pull/76) | Split-ticket and notable-price claims isolated by current evidence, explicit price coverage, connection risk, route/date, party, cabin, currency, and market; negative regressions and truthful scope copy; Team A |
| [Issue #74](https://github.com/itsjoaow-cyber/flight-hunter/issues/74) / [PR #75](https://github.com/itsjoaow-cyber/flight-hunter/pull/75) | Weekend Hunter (`/weekends`): deterministic U.S. federal-holiday long-weekend and weekend planner opening exact-date anywhere searches, with no planner provider calls or prices; Team B. Head `de30e15` passed [CI run 188](https://github.com/itsjoaow-cyber/flight-hunter/actions/runs/47258701417): audit with zero vulnerabilities, lint, TypeScript, 245 unit tests, production build, 16/16 browser tests |
| [Issue #71](https://github.com/itsjoaow-cyber/flight-hunter/issues/71) / [PR #72](https://github.com/itsjoaow-cyber/flight-hunter/pull/72) | Shared memory and claim protocol; claimed by Team A at 2026-12-03 22:04 EST and completed by this atomic documentation change |

`supabase test db` was not run for PR #70 because the required owner-controlled Supabase/Docker environment was unavailable. That is an explicit gap, not a pass.

## Prioritized executable work

1. **Booking and savings evidence:** add per-direction protection only when provider evidence supports it; preserve the new comparison boundaries in every future savings strategy.
2. **Provider reliability:** evaluate and implement one disabled-by-default authorized adapter at a time; preserve exact itinerary, party, cabin, currency, market, freshness, price scope, and seller-handoff boundaries.
3. **Private-beta infrastructure:** execute RLS tests in an authorized environment; define shared rate-limit/budget state, production configuration, health/rollback, and tenant-isolation evidence.
4. **Experience and discovery:** reversible responsive/accessibility improvements with rendered evidence; keep unsupported modules hidden or explicitly unavailable.
5. **NIP Intelligence, hotels, and cars:** provider-independent contracts and deterministic budgets first; enable only with authorized, verified inventory.

## Blockers and owner decisions

- Live Duffel/provider activation, billing, paid calls, financial-account connections, and production release require explicit owner approval.
- Supabase RLS execution needs an authorized configured environment with the CLI and Docker.
- Multi-instance release needs shared rate-limit and provider-budget state.
- Brand/domain remain provisional pending clearance; routine reversible design work is allowed, but a major rebrand or irreversible change needs owner approval.

## Archive rule

Do not accumulate session diaries here. Keep only active claims, current priorities, blockers, and verified milestones. Preserve detailed historical work in `HANDOFF.md`; close completed claims and link their PR/commit evidence.
