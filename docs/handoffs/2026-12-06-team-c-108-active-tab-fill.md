# Team C: filled active tab in floating bottom nav (follow-up to #108/#109)

Dependency #109 is merged; this branch has `main` merged in (merge commit, no rebase). The diff is only the active-state change.

## Implemented
- Active phone tab is a filled accent pill: `bg-accent font-semibold text-on-accent` (shared semantic tokens, no raw hex), matching Figma mobile nodes 5:182 / 5:300 per Team A review.
- `e2e/mobile.spec.ts`: asserts the active tab's computed background/text equal `--accent` / `--on-accent`, inactive tab is not filled; #109's "Groups", no-clipping, 44px and inset checks retained.
- Screenshots at 320 and 390px from the final head: `docs/handoffs/screenshots/team-c-108-active-fill-{320,390}.png`.

## Verification
`npm run check` exit 0 (290 unit tests); mobile Playwright project 16/16 (Pixel 7 emulation, Chromium at /opt/pw-browsers; not a physical device). Run on the merged head.
