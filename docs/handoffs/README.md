# Per-task handoffs

Every task or PR writes its handoff to its **own new file** in this directory. Do not append to `HANDOFF.md`; that shared append-only log made every merge conflict with every other open PR (issue #93).

## Rules

- One file per task or PR: `YYYY-MM-DD-team-<a|b|c>-<issue>-<short-slug>.md` (for example `2026-12-04-team-b-83-per-provider-cache.md`). Use the America/New_York date the task was claimed.
- Only the PR that owns a file edits it. Never edit another team's or another PR's handoff file; add a new file or comment on the issue instead.
- Update your file in the same PR as the change, including after review fixes. After merge it is a frozen record; later corrections go in a new file that links the old one.
- `HANDOFF.md` holds the current-state summary only. It changes only in a dedicated reconciliation PR (docs-only, one open at a time), which folds merged handoff files into that summary. Feature PRs do not touch it.
- `docs/roadmap.md` changes the same way: active claims live in GitHub issues; the roadmap tables are refreshed in reconciliation PRs.

## Template

```markdown
# <Title> (YYYY-MM-DD, Team X, issue #N, PR #M)

- **Problem:** what was wrong or missing, and which product priority it serves.
- **Change:** what was implemented; files changed.
- **Decisions/assumptions:** anything a reviewer or next agent must know.
- **Commands run (actual results):** e.g. `npm run check` passed (N unit tests). Never claim a command you did not run.
- **Not run / known gaps:** e.g. `supabase test db` (no environment).
- **Review/merge requirements:** CI head, independent review needed or not and why, deploy order.
- **Next steps:** exact, ordered.
```
