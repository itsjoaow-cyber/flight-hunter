# Team B — #127 stacked commits get exact-head CI (2026-12-06, ~13:20 ET)

## What
The three Team B desktop-home commits stacked on PR #128 (`bbfde54` header pill nav + command search,
`ff485e3` search panel with large From/To codes, `65e6d2c` deal feed table) had no CI because no PR
carried them. This session moved them, unchanged, onto `claude/peaceful-ptolemy-6erdfe` and opened a
stacked PR against #128's branch so the required check runs on the exact head and Team A can review
the stacked diff in isolation. No design code changed in this session.

## References opened
`docs/design/concept-c/references/desktop.png` (blob `e8cd35b`) and `foundations.png` (blob `b86dd88`),
both matching CONCEPT-C-MASTER.md; latest side-by-side `docs/design/screenshots/127-deal-feed-vs-reference.png`.

## Commands (actual results)
- `npm ci` — exit 0
- `npm run lint` — clean
- `npm run typecheck` — clean
- `npx vitest run` — 37 files, 311 tests passed
- `npm run build` — succeeded

## Known gaps (unchanged, not claimed)
Right rail still differs from 2:2 (Surprise / Weekend Hunter cards vs price history + "Search this trip"
CTA), no Tracked fares block when signed out, panel heights differ, demo fares lack times/flight numbers,
Satoshi blocked (#125). No visual parity or owner approval claimed.

## Next
1. Team A reviews #128, then the stacked PR (merge #128 first; the stacked PR then retargets to main).
2. Next Team B design task: right rail to 2:2 (price history card + trip summary + "Search this trip" CTA),
   using only real/labelled data.
