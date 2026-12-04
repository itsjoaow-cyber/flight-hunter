# Extend axe scans to login, public deals, saved and groups (2026-12-04, Team C)

- **Change:** `e2e/a11y.spec.ts` now also scans `/login`, `/public-deals`, `/saved`, `/groups` and `/groups/join` (desktop + mobile projects).
- **Result:** no serious or critical WCAG 2.x A/AA violations found on the new pages; no component changes needed.
- **Commands run (actual):** `npm ci`, `npm run build`; a11y spec via a temporary local Playwright config pointing at the pre-installed Chromium (not committed): 22/22 passed. `npm run check` not re-run (test-only change).
- **Caveat:** demo mode only; signed-in states with real saved/group data are not scanned. Automated axe covers only part of accessibility.
- **Next steps:** scan `/deals/[id]` and `/groups/[id]` with seeded demo data; keyboard-only walkthrough of the search form and airport picker.
