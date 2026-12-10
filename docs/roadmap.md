# NIP Hunter engineering roadmap

**Version:** 2026-12-04  
**Repository baseline:** use the current `main` commit and exact-head CI linked from each PR; this page is a coordination index, not a branch identity.

This is the shared coordination index for Teams A, B, and C. It stays short. Code, migrations, CI, provider responses, and linked evidence documents are authoritative; this page is not proof that a feature is live.

## ACTIVE SCOPE — owner directive 2026-12-06

Concept C redesign ONLY. See [master reference manifest](design/CONCEPT-C-MASTER.md) and the active directive in [AGENTS.md](../AGENTS.md). The older product priorities, lanes, claims and executable work below are historical context, suspended until the owner explicitly resumes them. For visual design the original Figma frames and pinned archived PNGs outrank legacy code. Team A reviews/integrates; Team B builds desktop and shared foundations; Team C builds mobile/tablet. No new backend or legacy UI work. Existing merge gates remain intact.

## Source-of-truth order

1. Merged code and migrations on `main`.
2. Required CI results and reproducible test output for the exact commit.
3. Current official provider documentation and authorized live responses.
4. [Security and release audit](AUDIT-2026-12.md) and [provider evidence](inventory-sources.md).
5. [HANDOFF](../HANDOFF.md) for the current-state summary and [per-task handoffs](handoffs/README.md) for recent work.
6. Issues, PR descriptions, and this roadmap for coordination only.

If a summary conflicts with code or evidence, correct the summary in a focused PR.

## Team lanes

Owner restructure, 2026-12-04 ([issue #77](https://github.com/itsjoaow-cyber/flight-hunter/issues/77)). Each team runs autonomously on its own schedule and does not depend on another team being available.

| Team | Agent and schedule | Primary lane | Branch prefix |
| --- | --- | --- | --- |
| Team A | OpenAI; every four hours at :45 | Critical engineering, architecture, security, targeted reviews | `team-a/` |
| Team B | Claude Opus; hourly at :15 | Flight engine, backend, provider integrations, pricing accuracy, savings engine, booking reliability, backend performance and caching | `team-b/` |
| Team C | Claude Sonnet; hourly at :35 | Frontend, UI/UX, mobile experience, accessibility, customer-facing improvements | `team-c/` |

Shared obligations for every team: security, tests, evidence integrity, review, and the handoff protocol in `AGENTS.md`. A harness-assigned branch (for example `claude/...`) is acceptable when the claim issue names it.

**Product priorities:** (1) reliable live public flight fares; (2) multiple legitimate, affordable flight API integrations; (3) accurate fare comparison and verification; (4) reliable direct booking and checkout handoffs; (5) backend performance, caching, and production readiness.

**Suspended or deferred:** NOX and unrelated projects are suspended. Hotels, car rentals, and AI assistants are deferred until the core flight product is launch-ready.

**Resource rules:** one focused task per session; read incremental changes, not the whole repository; avoid unnecessary subagents and duplicate reviews; check active claims first and never overlap another team's (or your own previous, still-active session's) work; exit when no meaningful unclaimed task exists; stop when acceptance criteria are met; never buy usage or services. Backend work that needs UI changes should keep the UI edit minimal and leave design/polish to Team C via a linked issue.

Lanes are flexible, not ownership locks. Claims made before the restructure stay with their original owner until closed. Never take over another team's active PR branch. Pick a nonoverlapping task or coordinate in the claim issue.

## Merge policy (owner-authorized 2026-12-04)

Agents merge their own eligible PRs to `main` without routine owner approval. A PR is eligible only when all hold on its current head commit:

1. Required CI (`Lint, types, tests, build`, including browser tests and audit) is green, and GitHub reports it mergeable with no conflicts.
2. The diff was reviewed against the claim issue's acceptance criteria and contains nothing outside that scope.
3. No unresolved review threads or outstanding "changes requested."
4. **Independent review is mandatory** (by Team A or a reviewer that did not write the patch) for changes to authentication, authorization (`policy.ts`, RLS migrations), secrets/env handling, provider activation, quota/budget limits, or checkout/booking handoff logic. Docs-only and test-only PRs do not need it.
5. Nothing needs an owner decision: paid provider activation, billing, production deployment, data deletion, or an irreversible rebrand.

Use a squash merge, then close the claim with a comment linking the merged commit and CI run; the milestones table and `HANDOFF.md` summary are refreshed in the next reconciliation PR. If a merge is blocked by conflicts or failing CI on your own PR, fix it (see `AGENTS.md`, Review queue and conflicts). If it is blocked on review, record the status in your PR's handoff file and an issue comment, then work on unblocking the queue before new work. Do not poll while waiting. GitHub branch protection cannot be read or enforced on the current plan (API 403), so this policy is the enforced rule.

## Active claims

| Owner | Issue | Scope and affected files | Acceptance criteria | Claimed (ET) | Status |
| --- | --- | --- | --- | --- | --- |
| — | — | No active claim at this snapshot | — | — | — |

A claim must name the owner, affected files, acceptance criteria, and timestamp before editing. Use a `team-a/`, `team-b/`, or `team-c/` branch. Claims expire when their issue closes; refresh an unchanged claim after 24 hours or mark it blocked. A stale claim is not permission to overwrite work—inspect branches and PRs first. Feature PRs do not edit this table; the claim issue is the live claim, and this table is refreshed in reconciliation PRs. Use issue comments for parallel status.

## Verified completed milestones

| Evidence | Result |
| --- | --- |
| [PR #60](https://github.com/itsjoaow-cyber/flight-hunter/pull/60) | Connection-protection evidence contract |
| [PR #62](https://github.com/itsjoaow-cyber/flight-hunter/pull/62) | Rendered connection-risk regression coverage |
| [PR #64](https://github.com/itsjoaow-cyber/flight-hunter/pull/64) | Current Ignav/LetsFG activation boundaries |
| [PR #66](https://github.com/itsjoaow-cyber/flight-hunter/pull/66) | Fare-only/all-in/unknown price coverage contract |
| [PR #69](https://github.com/itsjoaow-cyber/flight-hunter/pull/69) | Reconciled authoritative handoff |
| [PR #70](https://github.com/itsjoaow-cyber/flight-hunter/pull/70) | Price coverage preserved through tracking and flexible dates; merged commit passed lint, TypeScript, 235 unit tests, production build, 15/15 browser tests, and production audit with zero vulnerabilities |
| [Issue #74](https://github.com/itsjoaow-cyber/flight-hunter/issues/74) / [PR #75](https://github.com/itsjoaow-cyber/flight-hunter/pull/75) | Weekend Hunter (`/weekends`): deterministic U.S. federal-holiday long-weekend and weekend planner opening exact-date anywhere searches, with no planner provider calls or prices; Team B. Head `de30e15` passed [CI run 188](https://github.com/itsjoaow-cyber/flight-hunter/actions/runs/47258701417): audit with zero vulnerabilities, lint, TypeScript, 245 unit tests, production build, 16/16 browser tests |
| [Issue #71](https://github.com/itsjoaow-cyber/flight-hunter/issues/71) / [PR #72](https://github.com/itsjoaow-cyber/flight-hunter/pull/72) | Shared memory and claim protocol; claimed by Team A at 2026-12-03 22:04 EST and completed by this atomic documentation change |
| [Issue #131](https://github.com/itsjoaow-cyber/flight-hunter/issues/131) / PRs #133–#139 | Reliability Phase 1, owner-approved and merged 2026-12-06. Covers fail-secure auth, health endpoint, provider budgets and auth pause, search caps, Dependabot and nightly CI, and RLS pgTAP tests in CI (40/40). The Phase 1 head on main, `3aa1eba`, passed [run 47714297732](https://github.com/itsjoaow-cyber/flight-hunter/actions/runs/47714297732) with 43/43 browser tests. |
| [Issue #73](https://github.com/itsjoaow-cyber/flight-hunter/issues/73) / [PR #92](https://github.com/itsjoaow-cyber/flight-hunter/pull/92) | Evidence-safe split-ticket and notable-fare comparisons: exact route/date/party/cabin/currency/market plus compatible freshness, price coverage, and connection-risk scope; Team A |

`supabase test db` was not run for PR #70 because the required owner-controlled Supabase/Docker environment was unavailable. That is an explicit gap, not a pass.

## Prioritized executable work

1. **Booking and savings evidence:** preserve per-direction connection protection only when authorized provider evidence supports it; never infer protection from itinerary shape.
2. **Provider reliability:** evaluate and implement one disabled-by-default authorized adapter at a time; preserve exact itinerary, party, cabin, currency, market, freshness, price scope, and seller-handoff boundaries.
3. **Private-beta infrastructure.**
   - **Done:** shared rate-limit and budget state (#81, #87); RLS tests running in CI (#136, 40/40); health endpoint (#134); runbook (#138).
   - **Remaining:** production configuration and deployment, which is Phase 2 and needs owner approval; rollback evidence; live tenant-isolation evidence.
4. **Experience and discovery (Team C):** reversible responsive/accessibility improvements with rendered evidence; keep unsupported modules hidden or explicitly unavailable.
5. **Deferred — NIP Intelligence/AI assistants, hotels, and cars:** no new work until the core flight product is launch-ready.

## Blockers and owner decisions

- Live Duffel/provider activation, billing, paid calls, financial-account connections, and production release require explicit owner approval.
- Supabase RLS execution needs an authorized configured environment with the CLI and Docker.
- Multi-instance release needs shared rate-limit and provider-budget state.
- Brand/domain remain provisional pending clearance; routine reversible design work is allowed, but a major rebrand or irreversible change needs owner approval.

## Archive rule

Do not accumulate session diaries here. Keep only active claims, current priorities, blockers, and verified milestones. Detailed work records go in per-task files under `docs/handoffs/`; close completed claims and link their PR/commit evidence.
