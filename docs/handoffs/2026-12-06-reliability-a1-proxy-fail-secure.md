# Proxy and session fail securely on Supabase failure (2026-12-06, Reliability Team A, issue #131, PR A1)

- **Problem:** `src/proxy.ts` used `??` for the Supabase key, so an empty `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` hid `NEXT_PUBLIC_SUPABASE_ANON_KEY`. `await sb.auth.getUser()` was unguarded and had no time limit, so if Supabase threw or hung, every page failed or stalled. `/api/health` went through the proxy, so health probes called Supabase. In `getSession()`, an error *returned* by `getUser()` already produced the signed-out state (confirmed by test), but a *thrown* error (or a throwing client constructor) escaped and crashed the page.
- **Change:**
  - `src/proxy.ts`: uses `supabaseUrl()`/`supabaseKey()` from `src/lib/env.ts` (`||` fallback). Client creation and `getUser()` run in a try/catch with a 5 s timeout. On failure it logs `[proxy] ...` with only the error class name and returns a plain `NextResponse.next()`, so no cookies are set, including any the client staged before failing. `api/health` is excluded from the matcher.
  - `src/lib/auth/session.ts`: client creation and `getUser()` run in a try/catch. A throw logs `[auth] ...` (error class name only) and returns `null` (signed out). A returned error, or no user, still returns `null`.
  - New tests: `src/proxy-fail-secure.test.ts`, `src/lib/auth/session-fail-secure.test.ts`.
- **Decisions/assumptions:** The proxy does no authorization, and it never treats a failure as authenticated. `isDemoAuth()` depends only on configuration, so an outage cannot turn on demo personas (tested with a valid demo cookie). A returned `getUser()` error passes through the proxy unchanged: supabase-js clears cookies only for invalid sessions, which signs the user out, and leaves them alone for retryable network errors. Logs carry only `err.name`, because messages could echo request data. `src/proxy.test.ts` is deliberately not touched (owned by open PRs #84/#91). The matcher entry `api/health` is a prefix exclusion, the same style as the existing entries.
- **Commands run (actual results):**
  - Before the fix, the new tests gave 8 failed / 5 passed (session: throw ×4; proxy: anon fallback, throw, hang, health matcher).
  - After the fix: 13/13 passed.
  - `npm run lint` passed.
  - `npx tsc --noEmit`: only the known local `e2e/a11y.spec.ts` errors (`@axe-core/playwright` not installed).
  - `npx vitest run`: 35 files, 310 tests passed.
  - `npm run build` failed for an environment reason: `Could not find the Next.js package (next/package.json)`, because Turbopack does not follow the worktree's node_modules junction. CI builds.
- **Not run / known gaps:** Playwright not run. No live Supabase was used; the tests mock `@supabase/ssr`, `next/headers` and the server client.
- **Review/merge requirements:** Do not merge until CI is green on the exact head and an independent reviewer (not Reliability Team A) has approved. A conflict with #84/#91 on `src/proxy.ts` is possible. Resolve it by keeping this PR's try/catch, `supabaseKey()` and the matcher exclusion.
- **Next steps:** Independent review, then merge. After #91 lands, confirm `/api/health` still works with the matcher exclusion.
