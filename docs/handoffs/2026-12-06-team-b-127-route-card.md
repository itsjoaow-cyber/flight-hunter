# Team B, #127: Concept C desktop home route card (frame 2:2)

- **Owner:** Team B (Claude), scheduled run, 2026-12-06, about 18:15–18:45 America/New_York.
- **Branch:** `claude/peaceful-ptolemy-p2aq5t`, stacked on PR #130 head `b92ffc3`. Review with `git diff b92ffc3 HEAD`. No new PR was opened because Team B already has 3 PRs (#123, #128, #130) waiting for review. All three merge cleanly with `main` (checked with `git merge-tree`), and none has red CI.
- **References opened:** `docs/design/CONCEPT-C-MASTER.md`; `desktop.png` (blob `e8cd35b`, checked with `git hash-object`; all five blobs match). #110 and #126 are merged.

## What changed
- `src/components/home-panels.tsx` `HomeRouteCard`:
  - The map now uses a 516×316 viewBox scaled to the frame's card. Pins are at the positions measured from `desktop.png`: (132,115) and (372,123), with the plane at (252,77).
  - City/code pills sit under each pin, positioned as percentages. The bottom pill row and the "Featured route" text are gone.
  - New facts row, as in the frame's Distance row: "Fastest in the feed" with duration and stops, a decorative tick bar (≥1440 only), a green "Nonstop in the feed" badge only when a feed row is nonstop, and the "Sample data" badge.
  - **Honesty:** facts come only from the 4 rows the feed shows (new shared `feedDeals`), so every fact can be checked against a visible row. Using all sample fares first gave a 3h40m figure that wasn't on screen; that was rejected. **No distance:** airports have no coordinates (#125). **No departure/arrival times in the pills:** demo fares have none. In live mode (`sample: null`), the row states no flight facts and links to `/search?origin=NYC&to=LIS`.
- New `routeFacts` and `feedDeals` exports. `HomeDealFeed` uses `feedDeals`, so its behaviour is unchanged.
- Tests: 3 new cases in `src/components/home-panels.test.ts` covering `routeFacts`, facts drawn only from feed rows with no distance, and live mode.
- `docs/design/concept-c.md`: route-card contract.
- Screenshots (production build, demo mode, 1440, deviceScaleFactor 2): `docs/design/screenshots/127-route-card-vs-reference.png` (full page, pinned frame on the left) and `127-route-card-crop-vs-reference.png` (the card alone).

## Commands (actual results)
- `npm run check`: lint and typecheck clean, 38 files / 320 tests passed, build succeeded.
- Full Playwright suite with an uncommitted temporary config that sets `executablePath: /opt/pw-browsers/chromium`: **54/54 passed** (desktop and mobile, including axe).
- Measured on the production build: route card x496 y193 w556 h405 at 1440 (frame x497 y168 w555 h≈420). 0 horizontal overflow at 1280, 1440 and 1920. Below 1280 the card isn't rendered (`hidden xl:contents`), so nothing changes there.

## Known gaps vs desktop.png (not claimed)
- No distance figure and no times in the pills, by design (see above).
- The continent dot fields are coarser than the frame's map.
- The feed panel now starts about 10px lower than the frame, and with its footnote it extends past the 1024px fold.
- Unchanged and still open: the search panel height (≈998 vs 816; proposal on #127 waiting for Team C), Satoshi (#125), the "Tracked fares" wording (we use "Shortlisted fares").
- No owner visual approval.

## Next steps
1. Team A reviews #128, then #130, then this commit (move it onto #130 or into a stacked PR once the queue moves).
2. Once Team C acknowledges on #127: the panel foot (More options chip, notice moved out of the panel).
