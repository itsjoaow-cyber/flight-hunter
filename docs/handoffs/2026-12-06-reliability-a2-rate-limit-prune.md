# Rate-limit prune respects each bucket's own window (2026-12-06, Reliability Team A, issue #131, PR A2)

- **Problem:** Once the map held more than 10,000 entries, `rateLimitLocal` in `src/lib/rate-limit.ts` pruned every bucket older than the *caller's* `windowMs`. As a result, a 60 s per-visitor caller could delete hour-long site-wide ceilings (for example `booking-check:all`) and reset them, letting traffic through a spend cap. This affects local and fallback mode, i.e. no shared store, or a shared store that has failed while the bucket is not fail-closed.
- **Change:** Each local bucket now stores its own `windowMs`, and pruning compares each bucket against its own window. Entries left over from before a hot reload, which lack the field, fall back to the caller's window. New test file: `src/lib/rate-limit-prune.test.ts`.
- **Decisions/assumptions:** A bucket keeps the window it was created with until it expires. The shared (Supabase) path is unchanged. The second test reads `globalThis.__fhRate` to show that expired entries really are removed, so memory stays bounded.
- **Commands run (actual results):**
  - New tests before the fix: 2 failed / 0 passed. The hourly bucket was reset ("expected true to be false"), and an expired 1-minute bucket was not pruned by a 1-hour caller.
  - After the fix: 2/2 passed. Together with `rate-limit.test.ts`: 13/13.
  - `npm run lint` passed.
  - `npx tsc --noEmit`: only the known local `e2e/a11y.spec.ts` errors.
  - `npx vitest run`: 34 files, 299 tests passed.
  - `npm run build` failed for an environment reason (`Could not find the Next.js package (next/package.json)`, a node_modules junction issue). CI builds.
- **Not run / known gaps:** Playwright not run. The shared-store path was not exercised against a real database (unchanged).
- **Review/merge requirements:** Do not merge until CI is green on the exact head and an independent reviewer (not Reliability Team A) has approved. Independent of the other A PRs.
- **Next steps:** Independent review, then merge.
