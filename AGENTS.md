<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# NIP Hunter: agent guide (Claude Code + Codex)

## ACTIVE OWNER DIRECTIVE — Concept C only (2026-12-06)

This overrides every older roadmap, handoff, claim, task prompt and team lane concerning work scope. Project is NIP Hunter, repository itsjoaow-cyber/flight-hunter, NOT NOX. The owner rejected the legacy UI. Replace its visual composition with the approved Concept C, preserving functional search, honest prices, direct airline handoffs and existing providers. No legacy UI polish, backend roadmap work, provider changes, paid calls, deployment or new features. Keep older PRs parked.

Before any design work read [the master reference manifest](docs/design/CONCEPT-C-MASTER.md) and actually open the relevant original PNG(s) from its pinned commit. No live Figma call is necessary for routine work. If references are absent, unreadable or conflict, STOP design edits and report the blocker; never substitute legacy UI or your own design. Team B owns complete desktop composition and shared foundations; Team C owns complete mobile home/results and responsive composition; Team A independently compares actual rendered screenshots to originals, reviews all eligible design PRs in dependency order, and enforces existing CI gates. Partial component changes are not evidence of full-screen fidelity. Do not mark redesign complete without owner visual approval.


## Reliability baseline (owner-approved Phase 1, merged 2026-12-06, issue #131)

Merged on `main`. These are protections: keep them, and never weaken or bypass them.
- **Supabase failures fail secure.** Any auth or database error means signed out, never demo mode or another user's data (`src/proxy.ts`, `src/lib/auth/session.ts`).
- **`/api/health`.** The public response is `{status}` only. Detailed output needs `HEALTH_TOKEN`. It never calls a provider.
- **Provider safety.** Each real provider has a default budget that can be changed: SerpApi 20/day and 230/month, Duffel 150 and 3000, Travelpayouts 400 and 8000. A provider that returns HTTP 401 is paused for `PROVIDER_AUTH_PAUSE_MINUTES`. Each provider runs only with its own credential: there is never a silent switch to another paid provider or to demo data.
- **Search caps.** `SEARCH_VISITOR_DAILY_LIMIT` and `SEARCH_SITE_HOURLY_LIMIT` apply when SerpApi is configured.
- **Operations.** See [`docs/RUNBOOK.md`](docs/RUNBOOK.md). RLS pgTAP tests run in `.github/workflows/rls.yml`; evidence is in `HANDOFF.md`.
- **Needs the owner.** Phase 2 (accounts, secrets, hosting, deployment) and any paid calls or billing need explicit owner approval.

## Engineering memory entrypoint

Start with these concise, canonical documents. Code, CI, and provider responses are evidence; summaries are navigation, not proof.

- [`docs/roadmap.md`](docs/roadmap.md): current priorities, team lanes, active claims, blockers, and completion evidence.
- [`HANDOFF.md`](HANDOFF.md): current product state summary plus frozen history (feature PRs do not edit it).
- [`docs/handoffs/`](docs/handoffs/README.md): one handoff file per task/PR; read the newest ones for recent work.
- [`docs/AUDIT-2026-12.md`](docs/AUDIT-2026-12.md): security, release-readiness, and remediation evidence.
- [`docs/decisions.md`](docs/decisions.md): durable product and engineering decisions with evidence links.
- [`docs/inventory-sources.md`](docs/inventory-sources.md): provider access, licensing, cost, and activation boundaries.
- This file's architecture rules are the architecture entrypoint; follow linked domain docs before changing those areas.

Before editing, inspect open issues, PRs, recent branches, and the active-claims table. Claim a bounded scope in a GitHub issue with owner, affected files, acceptance criteria, and an America/New_York timestamp. Use a separate `team-a/`, `team-b/`, or `team-c/` branch and avoid active claims. Claims are advisory, not locks; choose nonoverlapping work when ownership is ambiguous. Close or refresh stale claims instead of silently taking them over.

## Teams (owner restructure, 2026-12-04)
- **Team A (Codex, hourly at :55):** independent Concept C visual QA and integration.
- **Team B (Claude, hourly at :15):** Concept C desktop composition and shared foundations only.
- **Team C (Claude, hourly at :35):** Concept C mobile/tablet composition only.

Priorities, suspensions/deferrals, and resource rules are in [`docs/roadmap.md`](docs/roadmap.md#team-lanes). One focused task per session; exit if no meaningful unclaimed work exists.

## Handoff protocol (mandatory)
1. At session start: read this file, `HANDOFF.md` (current state) and the newest files in `docs/handoffs/`, then run `git status`. Never overwrite or revert uncommitted work you didn't make; ask or work around it.
2. Before stopping: write or update **your own** handoff file `docs/handoffs/YYYY-MM-DD-team-<x>-<issue>-<slug>.md` (template in `docs/handoffs/README.md`) with what you implemented, files changed, decisions/assumptions, commands run with **actual** results, known issues, and exact next steps. Never claim a test/command passed unless you ran it.
3. Do not append to `HANDOFF.md` or edit another PR's handoff file. `HANDOFF.md` and the `docs/roadmap.md` tables change only in a dedicated docs-only reconciliation PR (one open at a time) that folds merged handoff files into the summary.

## Review queue and conflicts (owner rules, 2026-12-04, permanent)
- **Review before building.** Team A reviews existing open PRs (oldest and dependency-first) before starting new development. Any team may review another team's PR; the author's own team never counts as the independent reviewer.
- **Authors keep their PRs mergeable.** A team may merge `main` into its own open PR branches, resolve conflicts, push the fix, and rerun required CI without asking the owner. Use merge commits, never force-push or rewrite history, and never push to another team's branch (comment on its issue instead). Moving a PR's `HANDOFF.md` notes into its own handoff file is a routine conflict fix.
- **A blocked queue comes first.** If your team has 3 or more open PRs waiting on review, or any of them is conflicted or red, fix those (resolve conflicts, address review comments, split oversized PRs, post focused pre-review notes) before opening new PRs. Do not stop and wait for the owner, and do not keep generating PRs into a stalled queue.
- **Dependencies are explicit.** A PR that depends on another states it in its body; merge in dependency order and refresh dependants from `main` after each merge.
- **Never bypass gates.** Fresh required CI on the exact head and the independent review required by the roadmap merge policy are always needed. Never skip, disable or weaken tests or CI, never use admin overrides, and never merge your own PR on your own review when the policy requires independent review.
- **Escalate only** when credentials, spending, security incidents, destructive changes, production deployment, or genuine product decisions need the owner. Routine git conflicts, rebases, and agent coordination never need owner approval.

## Commands
- `npm run dev`: dev server at http://localhost:3000 (demo mode with no env vars)
- `npm run lint` / `npm run typecheck` / `npm test` / `npm run build`
- `npm run check`: all four in sequence
- `npm run airports:build` / `npm run airports:check-duffel`: regenerate or verify airport data
- `supabase test db`: pgTAP RLS tests in `supabase/tests` (needs Supabase CLI + Docker)

## Architecture rules
- UI in `src/app` + `src/components`; mutations only in `src/app/actions.ts` (server actions).
- Data access only through `DataStore` (`src/lib/store/types.ts`): `MemoryStore` (demo/tests) and `SupabaseStore` (RLS-backed). Get it via `getSession()`.
- Authorization rules live in `src/lib/store/policy.ts` **and** the RLS policies in `supabase/migrations`. Change both together and add a test in `memory.test.ts` / `supabase/tests/rls_test.sql`.
- Flight data only via `FlightProvider` adapters in `src/lib/providers`. Official APIs only; no scraping. Owner-approved exception (2026-12-01): `serpapi.ts` (SerpApi's Google Flights engine), the only source with airline-direct handoffs; keep it quota-capped (`SERPAPI_MAX_REQUESTS`, booking checks cached and rate-limited). Every `Deal` must carry an honest `dataKind`.
- Airports: `src/data/airports.json` is generated. Edit `src/data/metros.json` and run `npm run airports:build` (+ `npm run airports:check-duffel`); see docs/airports.md. `Deal.origin/destination` must always be actual airports, never metro codes.
- Never invent savings claims: `annotateNotable` is the only source of "below similar" badges.
- Provider secrets are server-only (`import "server-only"`). Never add `NEXT_PUBLIC_` to them.
- Tailwind v4 runs through the Turbopack loader rule in `next.config.ts`; there is no postcss config.
- Vitest is pinned to v3 (esbuild): Vitest 5 pulls in rolldown, whose unsigned native binary was blocked by Windows Application Control on the dev machine.
