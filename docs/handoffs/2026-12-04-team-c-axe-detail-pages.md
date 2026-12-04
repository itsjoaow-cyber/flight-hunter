# Team C: axe scans for saved-fare and group detail pages

- **Implemented:** two e2e axe scans (WCAG 2.x A/AA, serious/critical) in `e2e/a11y.spec.ts`: `/deals/[id]` (saves a sample fare as the demo user from an exact search, then opens it from Saved) and `/groups/[id]` (demo "Lisbon crew").
- **Files changed:** `e2e/a11y.spec.ts`, this file. No product code changed: both pages already pass.
- **Decisions:** the fare is saved through the UI (the save action needs a signed token), waiting for the form's status message before navigating.
- **Commands run:** `npx playwright test` (full suite, desktop+mobile), `npm run lint`, `npm run typecheck`; results in the PR description. Browser run used the preinstalled Chromium through a temporary `PLAYWRIGHT_BROWSERS_PATH` symlink, not a repo change.
- **Known issues:** automated axe covers only part of WCAG; no manual screen-reader pass done.
- **Next steps:** keyboard-only walkthrough of the search form and airport picker; desktop visual pass of saved/deals pages.
