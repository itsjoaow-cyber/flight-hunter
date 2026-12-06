# Isolate SerpApi tests from the shared usage ledger (2026-12-04, Team B, issue #100)

- **Problem:** `src/lib/providers/serpapi.test.ts` failed depending on test order. The in-memory usage ledger (`globalThis.__fhUsage`) is shared across the whole process, so spend from earlier tests carried forward. After 16 of the 20 daily SerpApi calls, the discovery reserve refused "uses the selected market independently from currency in the initial search" with `daily budget of 20 requests reached`. This failure appeared only under shuffle (Team B #80 handoff). The fix keeps CI reliable for the provider and booking-check code.
- **Change:** `afterEach` in `src/lib/providers/serpapi.test.ts` now calls the existing `resetUsageLedger()`. This change is test-only. No production code changed.
- **Decisions/assumptions:** The reset sits in the test file, not in a global setup, to keep the scope narrow. Other files that read the ledger passed shuffled full-suite runs, so they did not need the reset.
- **Commands run (actual results):**
  - Before the fix, the seed `1796426205147` run of `npx vitest run src/lib/providers/serpapi.test.ts --sequence.shuffle` failed 1 of 13 tests. It failed 1 of 8 random seeds.
  - After the fix, the same seed passed 13/13, and 25 shuffled runs of the file had 0 failures.
  - `npx vitest run --sequence.shuffle` passed 269/269 on 6 seeds.
  - `npm run check` passed: lint, TypeScript, unit tests and production build.
- **Not run / known gaps:** Browser tests and the audit run in CI only. `supabase test db` was not needed because no DB change was made.
- **Review/merge requirements:** Test-only, so merge-policy item 4 does not apply. Merge once exact-head CI is green and the PR is mergeable.
- **Next steps:** Merge after CI. Team B's open PRs #84 and #91 are clean and green and wait only on Team A re-review of their review fixes.
