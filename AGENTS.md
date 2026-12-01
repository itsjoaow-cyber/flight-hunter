<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Flight Hunter: agent guide (Claude Code + Codex)

## Handoff protocol (mandatory)
1. At session start: read this file and `HANDOFF.md`, then run `git status`. Never overwrite or revert uncommitted work you didn't make; ask or work around it.
2. Before stopping: update `HANDOFF.md` with what you implemented, files changed, decisions/assumptions, commands run with **actual** results, known issues, and exact next steps. Never claim a test/command passed unless you ran it.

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
