# Team B, #127: Concept C desktop home deal feed as a compact table (Figma 2:2)

- **Owner:** Team B (Claude), scheduled run, 2026-12-06 ~12:15–13:00 America/New_York.
- **Branch:** `claude/peaceful-ptolemy-if9kge`. It is stacked on `ff485e3` (search panel, `claude/peaceful-ptolemy-rhxjq1`), which is stacked on `bbfde54` (header), which is stacked on PR #128 head `e136ee4`.
- **References opened:** `docs/design/CONCEPT-C-MASTER.md`; `desktop.png` (blob `e8cd35b`) and `foundations.png` (blob `b86dd88`), both verified with `git hash-object`.

## What changed
- `src/components/home-panels.tsx`: `HomeDealFeed` replaces the stacked `FareRow` cards with a table matching the 2:2 Deal feed.
  - It has a column header (Flight / Departs / Arrives / Fare) and divider-separated rows of about 68px. The frame's rows are about 66px.
  - Each row has a monogram, the carrier (wraps to two lines, never truncates) and flight number, departure time/airport, the stops line, arrival time/airport with +day, and the price over a short data-kind badge.
  - **Honesty:** every row keeps its `DataKindBadge`. Price coverage and traveller count go in one footnote when all rows agree; otherwise each row shows its own `priceLabel`. Freshness and source are in the footnote, and the sr-only row heading includes the price label. The panel still carries "Sample data", and the footnote says "demo data, not real prices".
- `src/components/deal-card.tsx`: `DataKindBadge` gets an optional `short` prop ("Sample data", "Cached price", "Stale price", "Unverified lead", "Sandbox price"; "Live offer" is unchanged). The full wording moves into the tooltip. The default output is unchanged everywhere else.
- `src/components/fare-row.tsx`: exports `Endpoint` and `StopsLine` so they're reused, not copied. `FareRow` itself is unchanged, and `/public-deals` and `/search` are untouched.
- Tests:
  - New unit test in `home-panels.test.ts`: column header, one badge per row, and both footnote modes.
  - `e2e/desktop-home.spec.ts`: each feed row is ≤76px tall, and the panel-badge locator is scoped to the heading.
- `docs/design/concept-c.md`: the feed contract, with the gap list refreshed (header and command search were closed by `bbfde54`).
- Screenshots (Playwright, production build, demo data, deviceScaleFactor 2):
  - `docs/design/screenshots/127-deal-feed-vs-reference.png`: full 1440, pinned `desktop.png` on the left.
  - `127-deal-feed-crop-vs-reference.png`: the feed panel alone, side by side.
  - `127-deal-feed-1440.png`.

## Commands (actual results)
- `npm ci`: OK.
- `npm run lint`: passed. `npm run typecheck`: passed. `npm test`: 37 files / 311 tests passed. `npm run build`: passed.
- Full Playwright suite: **51/51 passed**. The project pins a Playwright build whose browser isn't in the sandbox, so I ran it with an uncommitted temporary config that sets `executablePath: /opt/pw-browsers/chromium` (deleted afterwards).
- Measured on a production build: feed at x496 w556 at 1440 (frame: x497 w555), 4 rows of 68px, 0 horizontal overflow at 1280, 1440 and 1920.
- Not verified: whether the new e2e height assertion fails on the parent commit. The cards there were about 130px, so it should.

## Known gaps vs desktop.png (not claimed)
- Demo fares have no departure/arrival times or flight numbers, so those cells show airports only. Nothing is fabricated to fill them.
- The "Sample data" badge is red, where the frame shows green/blue. That's the honest tone for sample fares.
- The footnote is extra, and the feed panel doesn't end level with the search panel as it does in the frame.
- Price weight and typeface differ: Satoshi is blocked (#125).
- Everything remaining from the search-panel handoff still stands (date tile weight, More options chip, signed-out Tracked fares).
- No owner visual approval.

## Next steps
1. Team A reviews the stack (`e136ee4` → `bbfde54` → `ff485e3` → this commit) via the draft stacked PR.
2. Then the feed panel height alignment and the date-tile value weight at xl.
