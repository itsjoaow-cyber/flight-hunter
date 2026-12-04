# Equal-height fare cards on desktop (2026-12-04, Team C)

- **Problem:** two-column results grid on desktop (1440px) had ragged rows because cards with extra badges were taller than neighbours.
- **Change:** `h-full` on the `DealCard` root (`src/components/deal-card.tsx`); grid items already stretch.
- **Commands run (actual):** `npm run check` passed (lint, typecheck, unit tests, build). Playwright script at 1440px: all 27 demo cards paired with equal height; no horizontal overflow on home/search/surprise/weekends/404.
- **Not run:** Playwright e2e suite; mobile re-check (single column, unaffected).
- **Review:** CSS-only; no independent review required.
- **Next steps:** extend axe scans to signed-in pages; desktop pass of saved/deals pages.
