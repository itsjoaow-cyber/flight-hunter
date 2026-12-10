# Deterministic rate-limit key assertion (2026-12-06, Phase 2 Team A, issue #145)

- **Problem:** `src/lib/rate-limit.test.ts` asserted the stored key `not.toContain("u1")`. The key's identity part is a base64url HMAC under a random per-process secret, which contains "u1" for about 1.5% of secrets, so the test flaked.
- **Change (test-only):** `src/lib/rate-limit.test.ts`. The shared-store test now stubs `APP_SECRET` to the fixed test secret, asserts the stored key equals `sharedKey("alert:u1", SECRET)`, and asserts its segments are `["alert", <not "u1">]`. A new regression test uses a secret (`collide-000000000000000000000054`) whose HMAC contains "u1". It checks that the key is still exactly the expected HMAC, has two segments, and has no raw `u1` segment. No production code changed.
- **Decisions/assumptions:** `secret()` reads `APP_SECRET` at call time, so `vi.stubEnv` (undone in the existing `afterEach`) controls it.
- **Commands run (actual results):** Before: `APP_SECRET=collide-000000000000000000000054 npx vitest run src/lib/rate-limit.test.ts` failed 1 of 11 tests (`expected 'alert:mqeu1W3X…' not to contain 'u1'`). After: the same command and plain runs (×3) each passed 12/12. `npm run lint` clean. `npx tsc --noEmit`: only the known `e2e/a11y.spec.ts` errors (7 lines). `npx vitest run`: 41 files / 369 tests passed (main baseline 41 / 368, +1 test).
- **Not run / known gaps:** `npm run build` (local junction; CI builds).
- **Review/merge requirements:** Do not merge until green CI + independent review.
- **Next steps:** None.
