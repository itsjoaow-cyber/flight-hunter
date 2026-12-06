# Concept C design foundation: tokens and component contracts

Status: **v0, foundation** (issue #106). Owner: Team B (desktop and shared foundations). Consumers: Team C (mobile), every page.

Offline Figma renders (owner-authorized fallback while Figma is blocked) live on branch `team-a/concept-c-offline-reference` (PR #110) under `docs/design/concept-c/references/`. Figma remains canonical; compare rendered screenshots against those images.

Values come from the written Concept C brief, the existing approved brand tokens, and Team A's review of #107 against the master Figma (Foundations node 5:457, desktop search panel node 2:176). The agent sandbox cannot open Figma (egress proxy 403), so any value not confirmed in that review is **pending Figma verification**. When Figma is checked, change the value in `src/app/globals.css` and this table in the same PR; component code must not need to change.

## Rules

1. Use semantic tokens (`bg-surface`, `text-muted`, `border-line`, `rounded-panel`). No raw hex values in components; `text-[#…]` is a review flag.
2. Midnight navy and electric cyan are the brand. Cyan marks the one primary action per view, focus, and selected state.
3. **Warm `saving` is only for verified savings**: output of `annotateNotable` (the "below similar" badge and anything derived from it). Never for promotion, status, warnings, or decoration. `src/app/design-tokens.test.ts` fails if a new file uses it; extending it requires confirming the source is `annotateNotable` and updating this file.
4. `caution` and `danger` describe state (stale fare, failed check, destructive action), never price.
5. Honest labels are part of the design: fare-only vs all-in, `dataKind`, freshness, and seller handoff text keep their current wording and placement.

## Color tokens

| Token (CSS var / Tailwind) | Value | Use |
| --- | --- | --- |
| `--canvas` / `bg-canvas` | `#020b19` | Page background (midnight navy) |
| `--surface` / `bg-surface` | `#07182b` | Panels, cards, inputs |
| `--raised` / `bg-raised` (alias of `--soft`) | `#10243a` | Hover, nested blocks, selected fare row |
| `--line` / `border-line` | `#1b3552` | Default borders and dividers |
| `--line-strong` / `border-line-strong` | `#2a4a6e` | Hover borders, active panel edges |
| `--ink` / `text-ink` | `#f5f8fc` | Primary text |
| `--muted` / `text-muted` | `#a7b7ca` | Secondary text, labels |
| `--on-accent` / `text-on-accent` | `#021022` | Text on cyan, success, or caution fills |
| `--cta` / `bg-cta` (alias of `--ink`) | `#f5f8fc` | Primary CTA pill fill ("Search flights") |
| `--on-cta` / `text-on-cta` | `#021022` | Primary CTA text |
| `--accent` / `bg-accent` | `#00bfff` | Electric cyan: primary action, focus ring, selection |
| `--accent-strong` | `#4fd3ff` | Cyan text on dark, links |
| `--accent-soft` | `#0a2d45` | Cyan wash behind selected chips/dates |
| `--glow` / `bg-glow` | `#005f8f` | Deep cyan tint: glows, active panel wash (Figma Foundations 5:457) |
| `--saving` / `text-saving` | `#ffb47a` | Verified savings text |
| `--saving-soft` / `bg-saving-soft` | `#2a1a10` | Savings badge fill |
| `--saving-line` / `border-saving-line` | `#6b4127` | Savings badge border |
| `--success` | `#22c55e` | Confirmed checks |
| `--caution` | `#fbbf24` | Stale or unverified state |
| `--danger` | `#f87171` | Errors, destructive actions |

Every text/background pair above is checked for WCAG AA (4.5:1) in `src/app/design-tokens.test.ts`.

## Typography

| Role | Face | Token |
| --- | --- | --- |
| UI: body, controls, prices, tables | Satoshi (falls back to Inter) | `font-sans` / `font-ui` |
| Display and titles: `h1`, `h2`, hero, large prices | Satoshi (falls back to Inter) | `font-display` |
| Logo / brand mark only | Exo 2 Black Italic, unchanged | `font-brand` (`logo.tsx` uses `--font-exo2`) |
| Code-like IDs only (booking refs) | Geist Mono | `font-mono` |

Type scale (Foundations 5:457), as Tailwind utilities:

| Utility | Size / line height | Weight | Use |
| --- | --- | --- | --- |
| `text-code-xl` | 56/56, -2% | Bold | Airport codes in the search panel (NYC, LIS) |
| `text-display` | 40/44, -2% | Medium | Page title ("Find flights") |
| `text-title` | 18/24 | Medium | Panel titles ("Price calendar", "Deal feed") |
| `text-body` | 15/22 | Regular | Body text and table cells |
| `text-label` | 13/18 | Regular | Field labels and meta |

Satoshi is licensed under the ITF Free Font License and served from Fontshare, which the sandbox cannot reach. To switch: add `src/fonts/satoshi-variable.woff2` and its licence, register it in `src/app/layout.tsx` with `localFont({ variable: "--font-satoshi" })`, and add the class to `<body>`. The token stack already prefers `--font-satoshi`, so no component changes are needed.

Figma uses DM Sans only as a stand-in for Satoshi; do not ship DM Sans. Exo 2 must not appear outside the logo (enforced in `design-tokens.test.ts`).

Prices and dates use tabular numerals (set on `body`). Sentence case everywhere; avoid adding new uppercase labels.

## Shape and spacing

- Radius by hierarchy: `rounded-control` (0.75rem) for inputs and fare rows, `rounded-panel` (1.5rem / 24px, Figma desktop search panel 2:176) for panels and cards, `rounded-full` for buttons and chips.
- Spacing uses the Tailwind 4px scale. Panel padding is `p-4`, or `sm:p-5` from 640px. Gaps between panels are `gap-4` (desktop `gap-6`).
- Touch targets are at least 44px (`min-h-11`) on every interactive element. Team A's viewport matrix (#104) enforces this at phone widths.

## Component contracts (`src/components/ui.tsx`)

| Export | Contract |
| --- | --- |
| `btn.primary` | One per view, `min-h-11`, pill. Concept C target is `bg-cta text-on-cta` (white pill); the restyle lands with the desktop layout PR, and it is cyan until then. |
| `btn.secondary` / `btn.ghost` | Surface or transparent; `text-ink` / `text-muted`. |
| `btn.danger` | `text-danger`; destructive actions only. |
| `input`, `fieldLabel` | Surface fill, `border-line`, focus `border-accent`, `aria-invalid` turns the border red. |
| `Card` | Panel surface; becomes `rounded-panel` in the layout PR. |
| `Badge` tones | `neutral`, `accent` (selection/info), `saving` (verified savings only), `green`/`amber`/`red`/`blue` (status). |
| `Notice` | `info` / `warning` / `error` with matching ARIA roles. |

Planned desktop contracts (Team B, next PRs; Team C mirrors them on mobile with the same tokens):

- **Desktop home (`/`, ≥1280px, issue #127, Figma 2:2):** `home` in `src/components/desktop-home.ts`. There is a title row ("Find flights"; the live-prices badge only when airline-direct is configured). Under it:
  - **Left:** the search panel (440px from 1440, 400px at 1280–1439, at x40), with signed-in groups and saved searches under it. Home renders `<SearchForm layout="panel" />`:
    - From/To come first in the DOM (Figma 2:2 and 5:182), so focus order matches the layout.
    - From `xl`, a chosen place shows as a large code (`text-code-xl`) with "City, all airports" or the city under it (`AirportPicker display="code-start" | "code-end"`), and the swap button is centred between the two codes.
    - Travellers and cabin become tiles with the label inside, and the submit button is the white `bg-cta text-on-cta` pill.
    - Below `xl` only the order changes (From/To before the trip-type chips, flexibility select after Direct only), plus a shorter "City or airport" placeholder.
  - **Centre:** `HomeRouteCard` (decorative dotted map scaled to the 2:2 card, pins at the frame's measured positions with city/code pills under them, then a facts row: "Fastest in the feed" duration and stops, a "Nonstop in the feed" badge only when a feed row is nonstop, and the "Sample data" badge. Facts come only from the four feed rows, so each one can be checked on screen. No distance, because airports have no coordinates (#125). In live mode the row links to a real search and states no flight facts) and `HomeDealFeed`, a compact table matching the 2:2 feed: a Flight / Departs / Arrives / Fare header, then about 68px rows with a monogram, carrier and flight number, times over airports, the stops line, and the price over a short `DataKindBadge` (`short`: "Sample data", "Live offer", "Cached price"; the full wording is kept in the tooltip). What the price covers is never dropped. A footnote states it when every row agrees; otherwise each row shows its own `priceLabel`. Freshness and source are in the footnote too. `/public-deals` and `/search` keep the full `FareRow`.
  - **Right rail:** `HomePriceCalendar`, Surprise me, Weekend Hunter, and `HomeTripSummary` (the white "Search this trip" pill).
  - **Data rule (`src/lib/home/featured.ts`):** with no real flight source configured, the panels show **demo-provider sample fares** for NYC to LIS. Every one is labelled "Sample data", and the calendar is the lowest sample fare per departure day, with empty days left empty. With any real source configured, the home makes **no provider call** and shows empty states that link to a real search. No mock fares are ever hard-coded.
  - **Smaller widths:** every layout class is `xl:`-prefixed, and the desktop panels are `hidden xl:contents`. Phones and tablets are pixel-identical to `main`.
  - **Still to match:** the white `btn.primary` on `/search` (#123), feed panel height (the frame ends it level with the search panel), demo fares carry no times or flight numbers so those cells show airports only, "More options" as a chip, the signed-out "Tracked fares" block, price history (needs observations), and Satoshi (#125).

- **Desktop shell (≥1280px):** three panels: search and filters (left, ~320px), results and fare rows (center, fluid), route map and price calendar (right, ~360px). From 1024 to 1279px the right panel folds under the results. Below 1024px Team C's mobile layout applies.
- **Fare row (`src/components/fare-row.tsx`, issue #112, shipped):** `FareRow({ deal, href?, aside?, footer?, selected? })`, matching Figma Components 2:147 and the desktop Deal feed in 2:2. The layout responds to the **row's own width** (`@container` on the article), not the viewport, so it fits the 516px Figma Deal feed inside the three-panel shell. From a 28rem (`@md`) content width it is one row with five aligned columns: airline monogram and name, departure time and airport, duration, stops line, arrival time and airport with +day, and price. The price column shows the amount, the `priceLabel` scope text with traveller count, and the `DataKindBadge`. A meta line below shows flight numbers, dates, cabin, a different-airport return, `ConnectionProtectionBadge`, the `saving` badge (only when `deal.notable` is set), freshness, and Details. From `@3xl` (48rem) the columns get wider fixed tracks. Below `@md` it stacks like a compact card with the same labels. In the narrow five-column range the carrier name wraps to two lines (`AirlineMark wrap`) instead of truncating, and the price scope text and data-kind badge wrap inside a 6.5–7.5rem price column. A selected row is `bg-raised` with a 3px cyan inset left edge and `aria-current`. The `aside` and `footer` slots take the airline check, split check, and save controls unchanged. Honest-label helpers are imported from `deal-card.tsx`, never copied. Preview: `/dev/fare-row-preview` (dev only). Screenshots: `docs/design/screenshots/112-fare-row-1440.png`, `112-fare-row-390.png` and `112-fare-row-516-feed.png`. Fit check: with `npm run dev` running, `node scripts/check-fare-row-fit.mjs` asserts that each 516px row keeps all five columns and the full price inside the row (set `PW_CHROMIUM_PATH` if the bundled browser is missing).
- **Price calendar:** builds on `.trip-calendar`. Weekend tint marks the day of the week, not price. Any price shown must come from a real search result, never interpolated.
- **Route map:** decorative SVG of origin and destination airports with a great-circle arc. It does not imply a routing or a price.
