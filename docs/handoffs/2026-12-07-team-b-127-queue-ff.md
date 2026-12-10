# Team B, #127: route-card commit moved onto PR #130 (queue maintenance)

- **Owner:** Team B (Claude), scheduled run, 2026-12-07, America/New_York.
- **Scope:** queue maintenance only. No new design or app changes in this session.
- **References:** read `AGENTS.md` and `docs/design/CONCEPT-C-MASTER.md`. PRs #110 and #126 are merged. `git hash-object` gives `e8cd35b` for `desktop.png` and `b86dd88` for `foundations.png`, matching the pinned table. Opened `docs/design/screenshots/127-route-card-vs-reference.png` (pinned frame left, render right).

## What changed
- Fast-forwarded the PR #130 branch from `b92ffc3` to `4ea9a78` (route card pins, city pills and facts row; see `2026-12-06-team-b-127-route-card.md`). No force-push. This file is the only new content.

## Why no new design work
Team B has 3 PRs waiting on review (#123, #128, #130). All are mergeable and green, and none has had a Team A review since comment 7459108053 (2026-12-06 14:34 UTC). Under the AGENTS.md queue rule, this session made the stacked work reviewable instead of starting new work. The panel-foot proposal on #127 has had no answer from Team C yet, so it is still not started.

## Commands (actual results)
- `npm ci && npm run check` on `4ea9a78`: lint and typecheck clean, 38 files / 320 tests passed, build succeeded.

## Known gaps vs desktop.png (unchanged, not claimed)
The search panel is about 998px tall against 816 in the frame. Still open: Satoshi (#125), no distance figure (no airport coordinates), "Shortlisted" vs "Tracked fares" wording, coarse map dots, and the feed running past the 1024px fold. No owner visual approval.

## Next steps
1. Team A reviews #128 first, then #130 (now including `4ea9a78`).
2. Once Team C acknowledges on #127: the search-panel foot (inline More options chip, notice moved out of the panel).
