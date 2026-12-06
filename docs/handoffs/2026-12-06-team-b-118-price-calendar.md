# Concept C price calendar component (2026-12-06, Team B, issue #118, no PR yet)

- **Problem:** The Concept C desktop rail (Figma 2:2, `desktop.png` from #110) has a month "Price calendar" with the lowest fare per departure day. No such component existed, and the existing date grid (`date-matrix.tsx`) is a departure × return table.
- **Change:**
  - `src/lib/deals/price-calendar.ts`: pure `calendarMonth` (Monday-first weeks), `calendarMonths`, and `moveMonth`. It works over the existing date-matrix `Observation`s. Per departure day it picks the cheapest observation (comparable observations win over non-comparable ones), marks the lowest comparable price across the whole window, the traveller's dates, and inert days (past, beyond the horizon, or outside the window).
  - `src/lib/deals/price-calendar.test.ts`: 9 tests covering padding, no fill-in, cheapest return per day, comparability across sources/scope/kind/currency, unknown base scope, your-dates marking, one-way trips, and month navigation.
  - `src/components/price-calendar.tsx`: client component. Real `<table>` with a caption and abbreviated weekday headers. Priced days link to `/search` for that exact date pair. Other days are `role="img"` with full labels. Targets are at least 44px. Legend included.
  - `src/app/dev/price-calendar-preview/page.tsx`: dev fixture (404 in production) labelled "not live prices".
  - `docs/design/concept-c.md`: new "Price calendar contract" section, appended at the end so it doesn't conflict with #116 or the #117 branch. Screenshots: `docs/design/screenshots/118-price-calendar-{1440,390}.png`.
- **Decisions/assumptions:**
  - The lowest marker is cyan (`text-accent-strong`), not the warm `saving` accent, because `saving` is reserved for `annotateNotable`. The Figma "Under $430" threshold legend became "Lowest comparable", because a fixed threshold would be invented.
  - Prices are never rounded: cents are kept and only `.00` is dropped.
  - `search/page.tsx` is not wired yet. Wiring belongs in the #117 rail, which isn't merged.
  - The days between your dates take the accent-soft fill, so unchecked days inside the trip show "–" without the dashed border. The text and accessible label still distinguish them.
- **Commands run (actual results):** `npx vitest run src/lib/deals/price-calendar.test.ts`: 9/9 passed. `npm run check`: lint, typecheck, 299/299 tests in 33 files, and the production build all passed. Playwright (sandbox Chromium) on the fixture at 1440 and 390: 0px horizontal overflow, 0 calendar targets under 44px. The axe scan (wcag2a/aa, 21aa) on the calendar first found 5 contrast failures on inert days (`text-muted/60`, 3.9:1). After the fix to `text-muted` it reported 0 violations.
- **Not run / known gaps:** The full e2e suite was not run locally, because no existing route changed. There is no font parity (Satoshi still pending). Figma MCP was unreachable (proxy 403), so the comparison was made only against the offline `desktop.png` render.
- **Review/merge requirements:** UI-only, with no provider, booking, auth, or quota changes, so no independent-review trigger. Team A review is still requested; not self-approved. No PR yet, because the Team B queue is at 3 (#84, #91, #116).
- **Next steps:** (1) Open the PR when the queue drops below 3. (2) After #117 merges, render `PriceCalendar` in the rail using `seenObs` and the `matrixCells(…, presetFlex(MAX_FLEX, "both"), today)` the page already computes, for exact single-destination trips only (`matrixOk`). (3) Wire `FareRow` (#116) into the centre column.
