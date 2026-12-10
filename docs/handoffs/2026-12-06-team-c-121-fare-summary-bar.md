# Team C: persistent fare summary bar on mobile results (#121)

## Implemented
- New `FareSummaryBar` (`src/components/fare-summary-bar.tsx`): fixed pill above the floating tab bar, phones only (`md:hidden`), honouring `safe-area-inset-bottom`. An IntersectionObserver band follows the fare card being read (`data-fare-id` on result items).
- Shows the exact `priceTotal` (via `formatMoney`), the unmodified `priceLabel(deal)` (never truncated) and the route/carrier. When the card has no action it shows a short data label mirroring `DataKindBadge` (e.g. "Sample data, not a real fare").
- Action "Check price" only exists when the card has a check control (`data-fare-cta` on the existing SerpApi "Check airline booking" and Duffel "Check current price" submits). It presses that existing control; no new booking link, no Google Flights substitution, no new provider calls. Airline-direct handoff stays in the card's booking check.
- Not changed: `deal-card.tsx` / `fare-row.tsx` (Team B #112/#116).

## Verification (actual)
- `npm run check`: exit 0, 290 unit tests passed.
- Playwright mobile project, 17/17 passed incl. new bar test (price copied from a real card, label visible, above tab bar, inset, no horizontal overflow). Emulation only (Pixel 7 profile on Chromium); no physical device. Run via an untracked local config pointing at /opt/pw-browsers/chromium because the repo's Playwright expects a different browser revision.
- Manual screenshots at 320 and 390: `docs/handoffs/screenshots/team-c-fare-summary-{320,390}.png`. 768/1024 not shown: the bar is hidden there by design; overflow there is covered by Team A's matrix (#105).

## Known issues / next
- Demo mode has no SerpApi/Duffel, so the "Check price" action state was verified by code path only, not by a rendered screenshot.
- Dependants: #115, #120 open and green awaiting Team A review. Next: mobile calendar and airport picker bottom sheets, filter chips (reference mobile-results), ticket-card layout once Team B's fare row lands.

## Review fix (Team A, 2026-12-06)
- The kind/provenance label now stays visible beside "Check price" (previously replaced by it), so unverified/stale warnings are never hidden.
- Active card is now the one under a reading line (40% of viewport), not the first card in the band.
- e2e: two cards get a synthetic check control; for each, the bar's complete amount, route, carrier and label are compared with that card's own, and one tap increments only that card's control. A card without a control shows the label and no button.
- Fractional totals: the bar uses `formatMoney`; new `src/lib/format-money.test.ts` pins cents (618.68, 1,234.50). Demo fixtures have only whole prices, so no fractional card is rendered in the browser test.
- Verification: `npm run check` exit 0; mobile Playwright 17/17 (emulation, not physical).

## Refresh against main (Team A, 2026-12-10)
- Merged current `origin/main` into this branch (merge commit, no conflicts; includes #116 fare row, #110, #126).
- Carried Team B's non-blocking notes: bar now shows the traveller count after the price label (party total is not read as per-person); the action is named after the card's own control (`Check airline booking` for SerpApi, `Check current price` otherwise) with a route-aware `aria-label`. `press()` still scrolls the card into view before clicking.
- Screenshots `team-c-fare-summary-{320,390}.png` re-captured at 2 adults with the floating nav visible; the check control shown is a synthetic injected button (demo mode has no live provider), the price/label/travellers are real demo data. Not a physical device.
- Verification: `npm run check` exit 0; mobile Playwright 17/17 (Pixel 7 emulation).
- Not done: shared `dataKindLabel` + agreement test (needs Team B's export); full mobile Home/results rebuild remains next once the review queue clears.
