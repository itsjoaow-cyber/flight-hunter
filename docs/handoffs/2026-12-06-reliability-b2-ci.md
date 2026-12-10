# Dependabot, nightly CI and the RLS pgTAP workflow (2026-12-06, Reliability Team B, issue #131, branch `reliability/b2-ci`)

- **Problem:** dependency and action updates were manual. CI ran only on PRs and pushes, so breakage from new upstream releases went unnoticed between merges. The pgTAP tests in `supabase/tests/` (`rls_test.sql`, `provider_budget_test.sql`) have never been executed: `rls_test.sql` itself says "NOT YET EXECUTED".
- **Change:**
  - New `.github/dependabot.yml`:
    - npm, weekly (Monday 06:00 ET). One grouped PR for minor and patch bumps, at most 3 open. Major bumps of `next`, `eslint-config-next`, `react`, `react-dom`, `@types/react`, `@types/react-dom` and `vitest` are ignored. Vitest stays on v3 per AGENTS.md.
    - github-actions, weekly, grouped, at most 2 open.
  - `.github/workflows/ci.yml`: only the `on:` block changed. Added `schedule` (nightly at 07:00 UTC) and `workflow_dispatch`. The steps are untouched, since open PR #103 edits them.
  - New `.github/workflows/rls.yml`:
    - Triggers: `workflow_dispatch`, weekly schedule (Monday 08:00 UTC), and `pull_request` on `supabase/**` or the workflow file itself, so it runs on this PR.
    - Permissions: `contents: read`.
    - Steps: `supabase/setup-cli@v3` with CLI `3.5.0`, then `supabase init`, then `supabase start -x <unneeded services>`, then `supabase db reset --no-seed` (applies all 6 migrations), then `supabase test db`.
    - It is not a required check.
- **Decisions/assumptions:**
  - The repo has no `supabase/config.toml`, so the workflow creates a default config in the runner. It is never committed or linked to a hosted project, and uses no secrets.
  - Versions: latest releases checked with `gh release list` on 2026-12-06 were setup-cli v3.2.0 and CLI v3.5.0. Flags come from the CLI docs via Context7 (develop branch). Those docs said `init` writes `supabase/config.jsonc`, but per the reviewer's reading of the CI run, CLI 3.5.0 actually wrote `supabase/config.toml`. Either way the file exists only in the runner.
  - **Verified by the first CI run (RLS run 47712209004, as reported by the independent reviewer): Files=2, Tests=40, Result: PASS.** That confirms:
    - the setup-cli v3 `version` input installs CLI 3.5.0;
    - every `-x` key is accepted;
    - `supabase init` succeeds with the existing `supabase/` folder; both pgTAP files (`rls_test.sql` 28 assertions, `provider_budget_test.sql` 12) pass.
  - `gotrue` (auth) is kept running because `rls_test.sql` inserts into `auth.users`.
  - The tests were written without a database; their first run passed. Any future failure is a finding to fix in the policies or the tests through a normal PR. Never weaken the tests.
- **Commands run (actual results):**
  - All three YAML files parse with `js-yaml`, and the `on:` and `updates` structures are as intended.
  - `npm run lint`, `npx tsc --noEmit` and `npx vitest run`: see the PR body (no source code changed).
- **Not run / known gaps:** neither workflow can run locally (no Docker or Supabase CLI locally, by instruction). The RLS result above comes from GitHub Actions on this PR, as reported in review; I did not open the log myself (to save API calls). The nightly CI schedule and Dependabot take effect only after merge to main.
- **Review/merge requirements:** green required CI plus an independent review. Do not merge until both. The RLS job is advisory, not a required check.
- **Next steps:**
  1. After merge, check that the first nightly CI run and the first weekly RLS run succeed, and that Dependabot opens grouped PRs.
  2. If a later run fails on assertions, open a focused issue with the failing test names and fix `supabase/migrations` and `src/lib/store/policy.ts` together, as AGENTS.md requires.
  3. A separate small PR can remove the stale "NOT YET EXECUTED" note from `supabase/tests/rls_test.sql`, which is outside this PR's files.

## Review follow-up (2026-12-06, independent Claude review: approve with nits)
- **`ci.yml` concurrency group** now includes `${{ github.event_name }}`. Without it, the new nightly `schedule` run and a `push` run on main shared one group with `cancel-in-progress` and could cancel each other. The owner coordinator authorized this one extra line; nothing else in `ci.yml` changed besides `on:`.
- **`dependabot.yml`** also ignores major bumps of `@types/node`, because CI pins Node 24.
- **`supabase db reset --no-seed` is kept**, even though `supabase start` already applies migrations on a fresh stack. It is cheap, makes the "all migrations applied to a clean database" step explicit, and keeps the job correct if the runner ever reuses state.
- **Commands run (actual):**
  - `npm run lint`: passed.
  - `npx tsc --noEmit`: 7 errors, all the known ones in `e2e/a11y.spec.ts`.
  - `npx vitest run`: 33 files, 297 tests passed.
  - YAML still parses with `js-yaml`.
