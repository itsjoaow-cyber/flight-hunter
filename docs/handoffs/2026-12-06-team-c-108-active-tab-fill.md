# Team C: filled active tab in floating bottom nav (follow-up to #108/#109)

**Depends on PR #109** (branch `claude/confident-hawking-suljnv`); merge #109 first.

## Implemented
- Active phone tab is now a filled cyan (`bg-accent`) pill with dark label/icon, matching `mobile-home.png` / `mobile-results.png` from the offline reference (PR #110). Previously a soft tint.
- One class change in `src/components/mobile-tab-bar.tsx`; no routes, search, prices or handoffs touched.

## Verification (actual)
- `npm run check`: ran; build completed. 
- `e2e/mobile.spec.ts` (mobile project, Pixel 7 emulation, Chromium at /opt/pw-browsers because the default headless-shell binary is missing in this sandbox): 3/3 passed.
- Manual Playwright probe at 320/375/390/430/768/1024: horizontal overflow 0 at all; tab items 56x48 (320), 67x48, 70x48, 78x48; hidden at 768/1024 (md+). Emulation only, no physical devices.

## Known gaps vs Figma (next PRs)
- Home search card: reference has large NYC / LIS airport codes, swap button, Departure/Return, Search flights pill; current home is a stacked form with hero logo.
- Results ticket cards and sticky "Check with airline" fare bar not yet built.
- Figma unreachable from sandbox; compared against offline PNGs only. No font parity claimed.
