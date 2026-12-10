# Concept C desktop home: integration refresh of the #128 + #130 stack (2026-12-10, Team B, issue #127)

- **Trigger:** the Team A integration handoff on #127 (Dec 10) and review 7580741130 on #128.
  - The `HomeTripSummary` sample qualifier was sr-only.
  - Team A asked for current integrated 1440/390 renders of the refreshed stack.
- **#128 (`claude/peaceful-ptolemy-jnai85`, head `6dfbd8c`):**
  - Merged `main` @ `5443005` with a merge commit; there were no conflicts.
  - The qualifier is visible (`trip-summary-sample`), with a unit assertion and an e2e check that hides the banner. (On `main`, the demo banner sits in the sticky header.)
  - Fixed a date bomb from `main` in `src/lib/store/discovery.test.ts` (#155). The `publicReader` test's fixed `expires_at` (`2026-12-08T12:00:00Z`) was compared against the real `Date.now()`, so it fails on clean `main` and every PR from Dec 8 (5/5 on a clean `main` worktree). Fix: fake only `Date`, pinned to the test's `NOW`, with real timers restored in `afterEach`. The assertions are unchanged.
  - Results: `npm run check` passed (50 files / 464 tests, build) and Playwright 48/48.
- **#130 (`claude/peaceful-ptolemy-6erdfe`):**
  - Another Team B session had already pushed equivalent fixes (`832dcc5` visible "sample data" qualifier; `fab7b63` shorter calendar cells for six-week windows). My parallel versions were dropped in favour of theirs.
  - Merged refreshed #128 into #130. The `home-panels` conflicts were resolved to #130's versions, and #128's now-duplicate qualifier e2e was removed (#130's covers it).
  - Results on the merged head: `npm run check` passed (52 files / 479 tests, build) and Playwright **55/55**, run with an uncommitted local config pointing at `/opt/pw-browsers` Chromium.
- **Evidence (this head):** `docs/design/screenshots/127-integrated-{1440,390}.png`, the `-full.png` versions, and `127-integrated-{1440,390}-vs-reference.png` (pinned `desktop.png` / `mobile-home.png` from `15b03ecb` on the left). 0 horizontal overflow.
- **Still open (not claimed):**
  - With no airport selected, the From/To boxes show no swap control, and the left panel is taller than the 816px frame. Both are #130 panel work; Team B's next task.
  - Mobile Home at 390 is still far from 5:182. That is Team C's lane (#129 draft; #115/#120/#122 conflicted).
  - Satoshi (#125).
- **Next:** Team A reviews #128 then #130 at these heads. Then Team B does the empty-state swap and panel height against 2:176.
