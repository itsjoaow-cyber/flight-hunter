# Friendly messages for missing search fields (2026-12-04, Team C, issue #95)

- **Problem:** `/search` URLs without `origin` or `to` showed zod internals ("Invalid input: expected string, received undefined") to customers (found in a 375px rendered check).
- **Change:** `src/lib/search/schema.ts` gives `origin` and `to` plain-language messages when absent; test added in `src/lib/search/schema.test.ts`.
- **Decisions/assumptions:** zod 4 `error` option; no behaviour change for valid input.
- **Commands run (actual results):** `npm run check` passed (lint, typecheck, unit tests, production build); `npm test`: 253/253 passed. Mobile screenshots at 375px of home, weekends, search, surprise showed no horizontal overflow.
- **Not run / known gaps:** Playwright e2e suite; desktop visual pass.
- **Review/merge requirements:** CI green on head; no independent review required (copy-only validation messages).
- **Next steps:** desktop visual pass of search error state; extend axe scans to signed-in pages.
