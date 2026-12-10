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

## 2026-12-10 follow-up: visible sample qualifier on the trip CTA (Team A comment 7580740548)
- `src/components/home-panels.tsx`: `HomeTripSummary` shows "sample data" as visible text under the amount
  (it was `sr-only`). The pill keeps one height and the arrow.
- `src/components/home-panels.test.ts`: asserts visible "from $412 sample data" and no `sr-only` in the CTA.
- `e2e/desktop-home.spec.ts`: new test scrolls the demo banner out of the viewport and asserts the qualifier is visible and in view.
- Evidence: `docs/design/screenshots/127-trip-cta-sample-qualifier-1440.png` (DPR 2, banner scrolled away).
- Commands (actual): lint and typecheck were clean, vitest 38 files / 320 passed, build OK. `desktop-home.spec.ts` (sandbox
  Chromium): 11 passed and 1 failed. The failure is "1440 rail … inside the 1024 frame" (CTA bottom 1046 > 1024), and it fails
  identically on `adc6c56` without this change, so it predates this fix. CI does not run e2e.

## 2026-12-10 CI fix: rail overflow depended on the date
- CI on `832dcc5` failed "1440 rail … inside the 1024 frame" (CTA bottom 1046). Root cause: the price calendar's 31-day
  window starts 30 days from today, so it spans 5 or 6 week rows depending on the start weekday. On Dec 7 (start Wed 6 Jan)
  it was 5 rows and passed; from about Dec 10 (start Sat 9 Jan) it is 6 rows and overflows by 22px. This was not caused by the qualifier change.
- Fix: `HomePriceCalendar` uses `min-h-9` cells when the window needs 6 rows (the maximum for 31 days), `min-h-10` otherwise.
  Unit test covers both cases.
- Commands (actual): lint/typecheck clean; vitest 38 files / 321 passed; build OK; Playwright desktop 39/39 and mobile 16/16
  (sandbox Chromium, today's date = 6-row worst case).
