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
  - Versions: latest releases checked with `gh release list` on 2026-12-06 were setup-cli v3.2.0 and CLI v3.5.0. Flags come from the CLI docs via Context7 (develop branch): `init` writes `supabase/config.jsonc`, `start -x` takes comma-separated container keys, and CI runs never prompt.
  - **Unverified until the workflow runs:**
    - the setup-cli v3 `version` input name;
    - that every `-x` key is accepted by CLI 3.5.0;
    - that `supabase init` succeeds when `supabase/` already exists without a config.
  - `gotrue` (auth) is kept running because `rls_test.sql` inserts into `auth.users`.
  - The first run may fail because of real RLS bugs (the tests were written without a database). That is a finding to fix in the policies or the tests through a normal PR. Never weaken the tests.
- **Commands run (actual results):**
  - All three YAML files parse with `js-yaml`, and the `on:` and `updates` structures are as intended.
  - `npm run lint`, `npx tsc --noEmit` and `npx vitest run`: see the PR body (no source code changed).
- **Not run / known gaps:** neither workflow can run locally (no Docker or Supabase CLI locally, by instruction). The RLS job's result is unknown until GitHub runs it on this PR.
- **Review/merge requirements:** green required CI plus an independent review. Do not merge until both. The RLS job is advisory: if it fails, record the failing assertions in #131 and decide on a fix before or after merging. The workflow is still useful when red.
- **Next steps:**
  1. Read the RLS job log on this PR.
  2. If it fails for a workflow reason (CLI flag, config), fix the workflow here.
  3. If it fails on assertions, open a focused issue with the failing test names and fix `supabase/migrations` and `src/lib/store/policy.ts` together, as AGENTS.md requires.
  4. Remove the "NOT YET EXECUTED" note from `rls_test.sql` once it passes.
