# Team B — #127 fold rail + shortlist commits into PR #130 (2026-12-06, ~17:20 ET)

## What
The two stacked Team B commits that had no exact-head CI — `66b46fa` (right rail as one panel, frame 2:2)
and `5665f2e` (shortlisted fares block under the panel CTA) — were fast-forwarded, unchanged, onto
`claude/peaceful-ptolemy-6erdfe` (PR #130). No new PR was opened (Team B queue is already at 5 open PRs).
No design code changed in this session.

## References opened
`docs/design/concept-c/references/desktop.png` (blob `e8cd35b`, per CONCEPT-C-MASTER.md) and the latest
side-by-side `docs/design/screenshots/127-shortlist-vs-reference.png`.

## Commands (actual results)
- `npm run check` on `5665f2e`: lint and typecheck clean, 38 files / 317 tests passed, build succeeded.
- `git push origin HEAD:claude/peaceful-ptolemy-6erdfe`: fast-forward `ed0c715..5665f2e`, no force.

## Known gaps (unchanged, not claimed)
- Search panel ~998px tall at 1440 vs 816 in the frame: "More options" disclosure and the demo notice still
  sit below the CTA. Proposed change (inline "More options" chip in the Direct only / ±days row) is posted on
  #127 for Team C, because it touches the shared `search-form.tsx`.
- From/To empty by default; "Direct only" is a checkbox chip; Satoshi blocked (#125).
No visual parity or owner approval claimed.

## Next
1. Team A reviews #128, then #130 (merge #128 first; #130 then retargets to `main`).
2. After Team C acknowledges on #127: More options inline chip to bring the panel to the 816px frame height.
