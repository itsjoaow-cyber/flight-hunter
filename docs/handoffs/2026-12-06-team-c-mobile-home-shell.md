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

## 2026-12-10 second refresh (Team A request): combined head with #130 (174d4fc)
Merged main (#130); main's versions kept, my two-file change reapplied (diff vs main is only `page.tsx` + one class in `search-form.tsx`). Local: lint, typecheck clean; 483 unit tests pass.
Flow driven with the sandbox Playwright against `next dev` (demo/sample data, no provider, no paid call): picked New York and Lisbon through the autocomplete options, default future dates (Sat Jan 9 – Sat Jan 16 2027), submitted, scrolled.
- `team-c-129-home-filled-vs-5-182.png`: filled mobile home (left original, right render). Shows the open autocomplete list; the form still differs from 5:182 (see gaps above).
- `team-c-129-results-top-vs-5-300.png`: populated results (not the error state). Does not match 5:300: no route card with arc, no chips row, fare cards are the legacy layout.
- `team-c-129-results-farebar-synthetic-vs-5-300.png`: fare bar visible. **Synthetic evidence:** demo fares can never be checked, so the bar is hidden by design (honest). I injected the same `data-fare-cta` button the repo's e2e uses (`e2e/mobile.spec.ts`) into the first four cards. The bar then shows route, price, "price total · coverage unknown · 1 traveller" and the card's own "Sample data, not a real fare" label. No live offer or airline handoff was exercised.
- 320px copies: `team-c-129-{home-filled,results,results-scrolled,fare-bar}-320.png`. Horizontal overflow 0 at 320 and 390 on home, results and fare-bar views.
- 44px scan of interactive elements on the results page at 320 and 390 flagged: the demo banner "Setup" link (33×15; #120 gives it a larger pseudo-element hit area, not measured here), the inline "Sign in to save fares" text link (46×17, legacy, not fixed here), the 16×16 "Direct only" checkbox (inside a 44px label) and 1×1 sr-only radios/skip link. Not fixed in this PR.
- The removed `team-c-results-shell-vs-reference.png` showed the error state; superseded by the files above.

## 2026-12-10 third pass (Team A feedback on 2018df0)
Changes (phones <768px only): results page order is Highlights, filters, sign-in line, fares; the date grid, price calendar and airport comparison move after the fare list (CSS `order`, no content removed). The Sort/Stops/Airline filters are one horizontally scrollable row. The sample-data warning is unchanged. The inline "Sign in to save fares" link has a 14px pseudo-element hit area above and below.
Evidence (sandbox Playwright, `next dev`, demo data; autocomplete picks NYC and LIS, then blur dismisses the list; listbox confirmed hidden):
- `team-c-129-home-closed-vs-5-182.png` (+ `-v2-320`): closed form. **Search flights is still below the floating nav at 390×844** (the legacy form is much taller than 5:182); that needs the phone form-body redesign and is not fixed here. It scrolls into reach and the page keeps its bottom padding.
- `team-c-129-results-firstfare-vs-5-300.png` (+ `-v2-320`): first fare card starts at y=517 at 390 (y=605 at 320, viewport 844). At 390 its carrier, route, $244 total and the "Sample data, not a real fare" label are above the nav. Sample warning and filters visible/scrollable.
- Hit test of the Sign in link (46×17 text box): `elementFromPoint` hits the link 12px above, at the top edge, centre, bottom edge and 12px below, at 320 and 390.
- Overflow 0 at 320 and 390 on home and results. lint and typecheck clean; 483 unit tests pass. Playwright e2e not run locally (sandbox browser mismatch); CI to confirm.
Not changed: still no route card with arc, no 5:300 fare card layout, no persistent bar with a real offer.

## 2026-12-10 fourth pass (Team A: focus order)
Problem: `max-md:order-last` moved the airport comparison/calendar after the fares visually but not in the DOM, so Tab would jump down the page and back up to the filters.
Fix: no CSS `order` is used any more. `Results` renders the calendar/airport block once, in the DOM position that matches the screen: before the filters from 768px, after the fare list on phones (`usePhone`, `useSyncExternalStore` on `(max-width: 767.98px)`; the server snapshot is the desktop order, so on a phone the block moves after hydration). The date-matrix card in `page.tsx` is back in its original position (it has a stateful `autoCheck`, so I do not remount it); its helper text is screen-reader-only on phones while closed, which keeps the first fare near the top.
Regression test: `e2e/mobile.spec.ts` "on a phone the airport comparison … follow the fares, and keyboard focus follows the same order": starts at Sort, Tabs through, asserts each focus target's page Y never goes up, that focus reaches the Nearby airports summary, and that it sits below the first fare. **Run only through the sandbox Playwright script against `next dev` (the repo runner cannot launch a browser here):** phone: Sort > Stops > Airline > Sign in > Nearby airports (y 3514, first fare y 671 before the compaction). Desktop at 1024 is unchanged (block before the filters, as on main). CI runs the new test.
Evidence: `team-c-129-results-firstfare-vs-5-300.png` (+ `-v2-320`): at 390 the first fare card starts at y=611 with carrier, route, $244 and sample label partly above the nav; at 320 it starts at y=727. The price sits at the nav's edge at 390; this is weaker than the previous pass (y=517) because the date-matrix card is back above the filters. Home Search flights is still below the nav (unchanged).
lint, typecheck clean; 483 unit tests pass.

## 2026-12-10 fifth pass (Team A: phone layout tightening)
Changes (phones <768px only; each keeps every field, option and message reachable):
- Home form: the trip-type / date-mode / flexibility / Anywhere / Direct-only pills are one horizontally scrollable row (`search-form.tsx`). Selected airport names clamp to two lines (`airport-picker.tsx`).
- Results: title `text-xl` below 400px, section gap 12px, searched-places line and the closed "Find cheaper dates" heading and helper text are screen-reader-only (still in the DOM; `searched-places` test id kept), sign-in line `text-xs`.
- The focus-order change from the previous pass is kept (calendar/airport block after the fares in DOM and on screen).
Measured with the sandbox Playwright against `next dev` (demo data; floating nav top = 774 at 844px):
| | 320 | 390 |
|---|---|---|
| Home, empty form: Search flights bottom | 664 | 648 |
| Home, NYC→LIS picked via autocomplete, list dismissed: Search flights bottom | 766 | 737 |
| Results: $244 amount bottom | 725 | 689 |
| Results: "Sample data, not a real fare" label bottom | 770 | 721 |
All above the nav (774); at 320 filled Home and the results label clear it by only 4–8px. Overflow 0 at both widths.
Evidence: `team-c-129-g-{home-empty,home-filled}-vs-5-182.png`, `team-c-129-g-results-vs-5-300.png` (original left, render right) and `team-c-129-g-*-320.png`.
Also re-ran the keyboard check logic: phone focus Sort > Stops > Airline > Sign in > Nearby airports, never upward; desktop unchanged. lint, typecheck clean; 483 unit tests pass. CI runs the Playwright suite.
Still not parity: no large IATA codes, no swap-between-codes layout, no route card with arc, no 5:300 fare card or persistent real-offer bar, header still shows Sign in rather than the bell. Draft stays.
