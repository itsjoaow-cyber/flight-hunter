# Team B — #127 desktop right rail to frame 2:2 (2026-12-06, ~14:30 ET)

Stacked on PR #130 head `ed0c715` (which is stacked on #128). Branch `claude/peaceful-ptolemy-6rni9a`.

## References opened
`docs/design/concept-c/references/desktop.png` (blob `e8cd35b`, matches CONCEPT-C-MASTER.md) and the previous
side-by-side `127-deal-feed-vs-reference.png`.

## What changed (xl / ≥1280px only)
- Right rail is now **one panel** (as in 2:2) holding: price calendar → compact **Surprise me** row (globe badge,
  "Not sure where to go?", arrow) → **fare chart** card in the frame's price-history slot → trip summary → white
  **Search this trip** pill. At 1440 the rail panel's right edge is 1400 and the CTA ends inside the 1024 frame.
- Weekend Hunter stays reachable on desktop: its card now sits under the rail panel (below the 1024 frame), since it is
  only linked from home. Below xl, the Surprise and Weekend cards are unchanged (Surprise card is `xl:hidden`).
- Calendar header: Sample badge beside the title; subtitle "Lowest round-trip fare per day (USD)" on one line.
  Calendar cells `min-h-10` (non-interactive cells, closer to the frame's ~40px).
- Trip summary: "Stay 7 nights" became **Departs** with the window range ("5 Jan – 4 Feb", "22–31 Jan" within a month).

## Honesty decisions
- The frame's card says "Price history, NYC to LIS … 14% below similar trips". The home has **no recorded route price
  history** (observations belong to a user's tracked targets) and `annotateNotable` is the only source of savings
  claims, so the card is titled **"Fares by day, NYC to LIS"**, plots the demo calendar's lowest sample fare per
  departure day with a Sample badge and "lowest sample fare in window", and in live mode is an empty state
  ("The trend fills in after you search this route."). Unit + e2e assert no "price history"/"below similar" text.

## Files
`src/app/page.tsx`, `src/components/home-panels.tsx` (+ `HomeSurpriseRow`, `HomeFareTrend`, `trendPoints`,
`dateRange`), `src/components/home-panels.test.ts`, `src/components/desktop-home.ts` (comment),
`e2e/desktop-home.spec.ts`, screenshots `docs/design/screenshots/127-rail-*.png`.

## Commands (actual results)
- `npm run lint` — clean; `npm run typecheck` — clean
- `npx vitest run` — 37 files, 313 tests passed
- `npm run build` — succeeded
- Full Playwright (desktop + mobile) with an uncommitted local config pointing at `/opt/pw-browsers/chromium`
  (installed @playwright/test wants a newer headless shell than the sandbox has) — **52/52 passed**

## Known gaps (not claimed)
- Calendar: no month navigation arrows, no "Your dates"/"Under $X" legend, window range not a month grid.
- Trip summary chevron (expand) not implemented; "Departs" label instead of "Dates".
- At 1280 the rail is 300px and copy wraps (no 1280 frame; responsive adaptation).
- Demo banner pushes the page 28px down vs the frame. Satoshi blocked (#125).
No visual parity or owner approval claimed.

## Next
1. Team A reviews #128 → #130 → this stacked diff (`git diff ed0c715 <this head>`).
2. Then: signed-out Tracked fares block under the search panel, panel heights.
