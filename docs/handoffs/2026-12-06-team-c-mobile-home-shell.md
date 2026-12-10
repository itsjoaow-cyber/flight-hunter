# Team C: Concept C mobile home shell (partial, frame 5:182)

**Not visual parity.** This is the first step of the mobile home. #128 has merged; this branch is refreshed on main (2026-12-10, merge commit; main's versions taken for #128 files, my two-file change reapplied). #120 and #122 are in main and untouched. #130 may overlap `search-form.tsx` (one class on the submit button).

## Opened and compared
Original `docs/design/concept-c/references/mobile-home.png` (390×844) against the rendered home at 390: `docs/handoffs/screenshots/team-c-home-shell-vs-reference.png` (left original, right render). Also 320/430/768 renders `team-c-home-shell-{320,430,768}.png`. The 375 and 1024 widths were rendered and checked for horizontal overflow only (none, at all six widths).

## Implemented (below 768px only; md+ and xl untouched)
- Hero photo, arc, big logo and tagline hidden; Concept C aurora/grid/star backdrop (`.concept-backdrop`, Team B's class) now also shows on phones.
- Left-aligned "Find flights" page title (the h1 is a single element shared with Team B's xl title, so the accessible name is "Find flights").
- Search panel radius 28px / 20px padding; white (`bg-ink text-canvas`) Search flights CTA.
- No change to `desktop-home.ts` (its test requires xl-only classes); mobile classes live in `page.tsx` / `search-form.tsx`.

## Still different from 5:182 (next steps)
1. Form body: reference has big 56px IATA codes (NYC / LIS) with city names and a circular swap, Departure/Return as plain labelled values, Round trip / One way pill plus "2 adults" pill. Ours still shows the legacy stacked inputs, Exact/Flexible toggle, Direct-only, Travellers/Cabin and "More options". Needs a phone variant of `SearchForm` that keeps every existing field and name.
2. Header: reference has bell button in place of "Sign in"; demo banner sits above the header.
3. "Tracked fares" section and fare card are not built (must use real tracked data, never the mock fare).
4. Tab bar overlap and Next dev badge in screenshots are dev-only/known.
5. Mobile results (5:300): route summary card with arc, filter chips, flight cards and persistent airline CTA; see #115/#122 for header and fare bar.

## Verification (actual)
- `npm run lint`, `npm run typecheck`: clean. `npm test`: 300 passed.
- Playwright e2e could NOT be run locally: the repo's Playwright wants a browser build that this sandbox lacks (`PW_CHANNEL=chromium` also failed). CI will run it. Screenshots were taken with the sandbox's global Playwright against `next dev`.
- Owner visual approval: not requested, not given.

## 2026-12-10 refresh
Re-rendered after merging main: lint, typecheck, 468 unit tests pass locally; no horizontal overflow at 320/375/390/430/768/1024. New comparisons: `team-c-home-shell-vs-reference.png` (vs 5:182) and `team-c-results-shell-vs-reference.png` (vs 5:300). The results render is still the legacy page and shows the full remaining gap; no results work is in this PR.
