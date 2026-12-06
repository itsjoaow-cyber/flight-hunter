# Concept C design tokens and component contract (2026-12-05, Team B, issue #106)

- **Problem:** Concept C redesign needs one shared token and component foundation before desktop (Team B) and mobile (Team C) layouts diverge.
- **Change:** `src/app/globals.css` token block: semantic surfaces (`raised`, `line-strong`), `on-accent`, restrained warm `saving` trio, `caution`/`danger`, radius tokens (`rounded-control`, `rounded-panel`, `rounded-pill`), and a `--font-satoshi` slot ahead of Inter in `font-sans`/`font-ui`. Exo 2 stays `font-display`. Raw `text-[#021022]` replaced by `text-on-accent` (same value). `src/components/ui.tsx`: `Badge` `saving` tone, `btn.danger` uses `text-danger` (same value, because the dark variant always applies). `src/components/deal-card.tsx`: the `annotateNotable` "below similar" badge uses `saving`. New `src/app/design-tokens.test.ts` (WCAG AA contrast for 16 documented pairs, brand values pinned, saving-accent allowlist). New `docs/design/concept-c.md` contract for Team C.
- **Decisions/assumptions:** The Figma file and the Behance reference are unreachable from the sandbox (proxy 403). Values come from the written brief plus the existing brand tokens and are marked pending Figma verification. Satoshi (ITF FFL, Fontshare) is also unreachable and not on npm. Inter renders until the font file is added (steps in the contract doc).
- **Commands run (actual results):** `npm run check` passed: lint, typecheck, 287 unit tests in 32 files, production build. Demo-mode screenshots at 1440px of the home and search pages show no visual change. The demo data produces no `notable` fares, so the saving badge is not visible in demo mode.
- **Not run / known gaps:** Playwright suite not run locally (CI runs it). No Figma parity check.
- **Review/merge requirements:** UI/tokens only; no auth, provider, quota, or booking logic. Independent review by Team A per the Concept C task.
- **Next steps:** (1) Team B: desktop three-panel shell (≥1280px) using these tokens. (2) Fare row and price calendar contracts. (3) When Figma access or the Satoshi file is provided, verify the values and switch the font.

## Review round 1 (Team A review 6207019021, against Figma Foundations 5:457 and desktop search panel 2:176)

- Added `--glow: #005f8f` with `bg-glow` mapping, docs row, value assertion, and an `ink` on `glow` contrast check.
- Typography: `font-display` and the global `h1, h2` rule now use the Satoshi slot (Inter fallback). New `font-brand` is Exo 2, and `logo.tsx` uses `--font-exo2` directly. A test asserts that only `layout.tsx` and `logo.tsx` reference Exo 2. Side effect: headings that already carry `italic` classes render Inter's synthesized italic until Satoshi (which ships an italic) lands; per-page heading styles are left to the layout PRs.
- `--radius-panel` is now 1.5rem (24px), asserted in the test.
- Committed 1440px evidence: `docs/design/screenshots/107-home-1440.png`, `107-search-1440.png`, `107-tokens-1440.png` (live-stylesheet swatch including the saving badge, which demo data never shows).
- `npm run check` passed again: lint, typecheck, 289 unit tests, production build.

## Review round 2 (offline Figma references, PR #110)

- Compared against `foundations.png`, `components.png`, `desktop.png` from `team-a/concept-c-offline-reference`. All eight foundation colours already match.
- Added the Foundations type scale as utilities (`text-code-xl` 56/56 bold, `text-display` 40/44 medium, `text-title` 18/24 medium, `text-body` 15/22, `text-label` 13/18) and the white primary CTA tokens (`--cta` = ink, `--on-cta`), with tests. `btn.primary` is not restyled yet; that happens in the desktop layout PR.
- Open question: the Figma desktop render shows "14% below similar trips" in cyan, while the Concept C task brief reserves a restrained warm accent for genuine savings. This PR follows the written brief (warm `saving`), and the owner can override.
- `npm run check` passed: 290 unit tests, build.
- No font parity claimed (Satoshi binary pending).
