# Team B, #127: Concept C desktop home search panel (Figma 2:2, panel 2:176)

- **Owner:** Team B (Claude), scheduled run, 2026-12-06 ~11:15–12:00 America/New_York.
- **Branch:** `claude/peaceful-ptolemy-rhxjq1`. It is stacked on `claude/peaceful-ptolemy-sc8jl2` (`bbfde54`, header pill nav and command search), which is stacked on PR #128 head `e136ee4`. Only this branch could be pushed from this session.
- **References opened:** `docs/design/CONCEPT-C-MASTER.md`; `desktop.png`, `foundations.png` and `mobile-home.png` at the pinned archive (now on `main` via #110).

## What changed
- `src/components/search-form.tsx`: new `layout?: "default" | "panel"` prop. `/search` and every other caller keep `default` and are unchanged. In `panel` (home only):
  - From/To render first, in their own two-column block with a divider.
  - The `±N days` select moves after "Direct only" (Figma chip order).
  - From `xl`: sentence-case 13px labels, To right-aligned, the swap button centred between the codes, travellers and cabin as tiles with the label inside, and the white CTA (`bg-cta text-on-cta`).
  - The placeholder becomes "City or airport", since the 155px columns truncated the long one.
- `src/components/airport-picker.tsx`: new `display?: "default" | "code-start" | "code-end"`.
  - From `xl` in code mode, a chosen place shows as a 56px code, with "New York, all airports" (metro) or the city (airport) under it.
  - The remove × is hidden at `xl` in code mode, where the code itself is the change control.
  - The listbox widens to 24rem.
  - The button's accessible name is unchanged.
- `src/app/page.tsx`: `<SearchForm layout="panel" />`.
- `e2e/desktop-home.spec.ts`: new test covering:
  - the codes on one row, flush with the panel edges;
  - the swap centred;
  - From before the trip-type toggle in the DOM;
  - the CTA background `rgb(245, 248, 252)`;
  - 0 overflow.

  It fails on the parent commit (the panel layout isn't there) and passes here.
- `docs/design/concept-c.md`: the home-panel contract and the updated list of remaining gaps.
- Screenshots (Playwright, deviceScaleFactor 2, demo data, NYC→LIS chosen through the real picker):
  - `docs/design/screenshots/127-search-panel-vs-reference.png`: full 1440, pinned `desktop.png` on the left.
  - `127-search-panel-crop-vs-reference.png`: the panel alone, side by side.
  - `127-search-panel-1440-filled.png`, `127-search-panel-1440-empty.png` and `127-search-panel-390-filled.png`.

## Phones (Team C lane): what changes below xl
On home only, the DOM order is From/To, then the chips, then dates. This matches mobile frame 5:182, which also puts From/To first. The flexibility select moves after Direct only, and the placeholder is shorter. No mobile styling changed. Team C can drop the `xl:` prefixes in `panelCls` and the picker's code mode to get the 5:182 large codes on phones.

## Commands (actual results)
- `npm ci`: OK.
- `npm run check`: lint passed with 0 errors (its 1 warning came from my temporary local Playwright config, since deleted). Typecheck passed, 37 files / 310 tests passed, and build passed.
- Full Playwright suite: **51/51 passed**, desktop and mobile, including axe. The project pins Playwright 1.65, whose browser isn't in the sandbox, so I ran it with an uncommitted local config that sets `executablePath: /opt/pw-browsers/chromium`.
- Measured at 1440 with places chosen: form content box x65 w390; From x65 w155; To x300 w155 (right edge 455); swap centred at x260; no horizontal overflow at 1440 or 390.

## Known gaps vs desktop.png (not claimed)
- Date tile values are bold. The reference uses regular weight, but `.trip-date strong` is shared with `/search`.
- Chips are about 4px taller than the reference, because they keep 40px touch targets.
- "+ Add destination" (multi-destination) shows under LIS. The reference has none; it's kept for functionality.
- "More options" is still the folding block, not a chip.
- The demo notice sits in the panel.
- "Tracked fares" shows only when signed in (it's real data).
- Satoshi is blocked (#125).
- No owner visual approval.

## Next steps
1. Fold this and `bbfde54` into #128, or open a stacked PR after #128 merges. Team A reviews.
2. Make the date-tile value weight regular at xl on home only.
3. Make "More options" a chip at xl.
