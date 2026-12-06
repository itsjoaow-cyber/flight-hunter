# Team B — #127 desktop search-panel foot: shortlisted fares (2026-12-06, ~16:15 ET)

Branch `claude/peaceful-ptolemy-y5yulw`, stacked on `66b46fa` (right rail, `claude/peaceful-ptolemy-6rni9a`), which is
stacked on PR #130 head `ed0c715` → #128. Not opened as a PR: Team B already has 3+ PRs waiting on review (#128, #130,
#123). Review with `git diff 66b46fa <this head>`.

## References opened
`CONCEPT-C-MASTER.md`; `desktop.png` (blob `e8cd35b`) and `foundations.png` (blob `b86dd88`), both verified with
`git hash-object` against the manifest.

## What changed (xl / ≥1280px only)
- New `src/components/home-shortlist.tsx`: the block under the panel CTA in frame 2:2 (title + "View all", one fare
  card: carrier monogram + flight number, city over large airport code each side, plane with duration · stops, times,
  dashed divider, cabin · travellers, data-kind badge + price).
- `src/app/page.tsx`: loads `listDeals()` for a signed-in session, takes the newest by `createdAt`, resolves real
  airport cities, and renders the block inside the panel after the form, `hidden xl:block`.
- Tests: `src/components/home-shortlist.test.ts` (4) and two e2e tests in `e2e/desktop-home.spec.ts`
  (signed-out empty state at x65 w390 below the CTA; sign in as demo Ana, save a fare, the card appears with
  "Sample data" / "as shortlisted", "View all" → `/saved#sl`, 0 overflow; hidden at 1024).

## Honesty decisions
- Frame copy is "Tracked fares". A shortlisted fare is a snapshot nobody re-prices, so the block says
  **"Shortlisted fares"** (the app's term on `/saved`) and the card adds "<priceLabel>, as shortlisted · <Freshness>".
  It keeps the fare's own `DataKindBadge`; no savings claim. Signed out / nothing saved → empty state, never a mock fare.

## Evidence
- `docs/design/screenshots/127-shortlist-panel-crop-vs-reference.png` (panel 2:176 crop, reference left)
- `127-shortlist-vs-reference.png` (full 1440), `127-shortlist-1440-signed-in.png`, `127-shortlist-1440-signed-out.png`
  (production build, demo data, DPR 2). Measured: block x65 w390 at y811; scrollWidth 1440.

## Commands (actual results)
- `npm run check`: lint clean, typecheck clean, 38 files / 317 tests passed, build succeeded.
- Full Playwright (uncommitted local config with `executablePath: /opt/pw-browsers/chromium`, `APP_SECRET` set): **54/54 passed**.

## Known gaps (not claimed)
- The panel is now ~998px tall at 1440 (frame 816): "More options: budget, market, currency" disclosure and the
  provider-status notice still sit between the CTA and this block / below it. Next: make "More options" the inline chip
  in the Direct only / ±days row (frame), and decide where the demo notice lives. That touches `search-form.tsx`
  (shared with Team C) — coordinate on #127 first.
- From/To are empty by default (frame shows NYC/LIS); "Direct only" is a checkbox chip; Satoshi blocked (#125).
No visual parity or owner approval claimed.
