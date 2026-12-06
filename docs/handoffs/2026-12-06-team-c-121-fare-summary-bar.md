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
