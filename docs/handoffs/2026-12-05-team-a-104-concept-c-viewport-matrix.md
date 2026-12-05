# Concept C responsive viewport matrix (issue #104, Team A, 2026-12-05)

## Scope
Test-only QA tooling for the approved Concept C redesign. No application UI, provider, booking, data, production configuration, or active Team B/Team C files changed.

## Changes
- Added `e2e/concept-c-layout.spec.ts`.
- Exercises the home/search shell at 320, 375, 390, 430, 768, 1024, 1280, 1440, and 1920px widths.
- Fails on document horizontal overflow, horizontally clipped core search controls, missing mobile navigation, or primary/mobile-nav touch targets below 44×44px.
- Attaches a full-page PNG for every viewport to the Playwright test result.
- Runs only in demo-mode browser tests; no provider keys or paid calls.

## Evidence
Not yet verified at this checkpoint. Required CI must run `npm run check` and the full Playwright suite on the exact PR head. Screenshot attachments are QA evidence only; they do not establish Figma parity or owner approval.

## Next
Review the exact diff and CI. If green, keep the test available for Team B/Team C redesign PRs. Final Concept C review must compare actual implementation screenshots with the master Figma file and preserve search/booking behavior.
