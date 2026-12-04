# Loading skeletons for groups and fare details (2026-12-04, Team C)

- **Change:** added `loading.tsx` (role=status, labelled, pulse skeleton + spinner text matching `/saved`) for `/groups`, `/groups/[id]` and `/deals/[id]`, which previously showed a blank page during server fetches.
- **Decisions:** copy-only/visual; no data claims; no behaviour change.
- **Commands run (actual):** `npm run check` passed (lint, typecheck, unit tests, production build); `npm test` result line recorded below.
- **Not run:** Playwright e2e, desktop/mobile screenshots (no data-bearing session in sandbox).
- **Review:** no independent review required (visual-only).
- **Next steps:** loading state for `/public-deals`; desktop visual pass of search error state.
      Tests  269 passed (269)
