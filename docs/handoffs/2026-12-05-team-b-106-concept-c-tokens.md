# Concept C design tokens and component contract (2026-12-05, Team B, issue #106, PR #107)

- **Problem:** The Concept C redesign needs one shared token and component foundation before the desktop (Team B) and mobile (Team C) layouts diverge.
- **Change (final head):**
  - `src/app/globals.css` token block: surfaces (`canvas`, `surface`, `raised` = `soft`), `line-strong`, `glow` (#005f8f), `on-accent`, white primary CTA (`cta` = ink, `on-cta`), restrained warm `saving` trio, `caution`/`danger`. Foundations type scale utilities: `text-code-xl` 56/56 bold -2%, `text-display` 40/44 medium -2%, `text-title` 18/24 medium, `text-body` 15/22, `text-label` 13/18. Radius tokens: `rounded-control` 12px, `rounded-panel` 24px, `rounded-pill`.
  - Typography: `font-sans`, `font-ui`, `font-display` and the global `h1, h2` rule use the Satoshi slot (`--font-satoshi`, Inter fallback until the licensed file lands). Exo 2 Black Italic is logo-only: `font-brand`, and `logo.tsx` uses `--font-exo2`.
  - No-op swaps: `text-[#021022]` → `text-on-accent`; `btn.danger` → `text-danger` (same values).
  - `src/components/ui.tsx`: `Badge` `saving` tone. `src/components/deal-card.tsx`: the `annotateNotable` "below similar" badge uses it.
  - `src/app/design-tokens.test.ts`: brand values pinned, Figma radius/type-scale/typography contract, AA contrast for 18 pairs, saving-accent allowlist, and Exo 2 limited to `layout.tsx` + `logo.tsx`.
  - `docs/design/concept-c.md`: contract for Team C. 1440px evidence in `docs/design/screenshots/107-*.png`.
- **Decisions/assumptions:** Values were verified against Figma Foundations 5:457 and desktop search panel 2:176 in Team A's reviews, plus the offline Figma renders from PR #110 (Figma remains canonical). The warm savings accent follows the controlling Concept C brief even though the Figma desktop render shows cyan; Team A confirmed no change. `btn.primary` stays cyan here, and the white pill restyle belongs to the desktop layout PR. Headings that already carry `italic` show Inter's synthesized italic until Satoshi lands.
- **Commands run (actual results):** `npm run check` passed on the final head: lint, typecheck, 290 unit tests in 32 files, production build. Exact-head CI on `6cc842d` passed: audit 0, 290 tests, build, 42/42 Playwright.
- **Not run / known gaps:** No font parity yet (Satoshi binary pending from a licensed source). Playwright not run locally (CI ran it).
- **Review/merge requirements:** Independent Team A review (rounds 6207019021 and 6207307852). No auth, provider, quota, or booking logic touched.
- **Next steps:** (1) Team B desktop three-panel shell (≥1280px) against `desktop.png`, including the white CTA restyle. (2) Fare row and price calendar to the `components.png` contracts. (3) Switch the font once the licensed Satoshi file is supplied.

## Review history

- Round 1 (6207019021): added `--glow`; moved headings/display to the Satoshi slot with Exo 2 logo-only; set the panel radius to 24px; committed 1440px screenshots.
- Round 2 (offline references, PR #110): all eight foundation colours matched; added the type scale and CTA tokens.
- Round 3 (6207307852): reconciled this handoff and the PR body with the final head.
