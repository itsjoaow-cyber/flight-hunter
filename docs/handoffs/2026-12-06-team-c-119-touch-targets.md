# Concept C mobile touch targets on home search options (2026-12-06, Team C, issue #119)

- **Problem:** baseline probe at 320/390 found sub-44px targets on the home screen: Anywhere chip 40px, date-flex select 19px, footer "Privacy & security" link 16px, small banner links.
- **Change:** option chips `min-h-11` and the flex select stretches to the chip; footer link `inline-flex min-h-11`; demo-banner "Setup" and "Connect one" links get an invisible 44px hit area (`after:` pseudo-element, no layout change). New mobile e2e test that measures the real `<select>` (not its wrapper) and probes the Setup hit area with `elementFromPoint`. Review follow-up: the select was 42px (1px chip borders) so it now has `-my-px min-h-11` (44px); the Setup area was 43px so it is now `-inset-y-4`. Above Setup the hit area is clipped by the viewport top because the banner is the first row. No behaviour, price or handoff change.
- **Commands run (actual):** `npm run check` passed (lint, types, tests, build). Mobile Playwright project (Pixel 7 emulation, sandbox Chromium via an uncommitted temporary config): 17/17 passed including the new test. Baseline probe at 320/390 showed 0px horizontal overflow before the change.
- **Not run:** physical iOS/Android and WebKit; separate 320 re-probe after the change (chips only grew in height); full desktop Playwright project.
- **Known gaps vs Figma (mobile-home.png):** home has no compact From/To panel with large airport codes, swap button, or tracked-fares ticket cards; these depend on Team B's shared contracts (#112) and need a separate claim.
- **Review:** UI-only; Team A review requested, not self-approved.
- **Next steps:** calendar/airport-picker touch audit; Concept C compact search panel; ticket cards after #112.

- **Screenshots (Chromium emulation, Setup hit area outlined dashed):** `docs/handoffs/screenshots/team-c-119-home-{320,390}.png`.
