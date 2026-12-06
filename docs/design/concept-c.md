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

- **Desktop shell (≥1280px):** three panels: search and filters (left, ~320px), results and fare rows (center, fluid), route map and price calendar (right, ~360px). From 1024 to 1279px the right panel folds under the results. Below 1024px Team C's mobile layout applies.
- **Fare row:** airline, times and stops, duration, price with its fare-only/all-in label, `dataKind`/freshness, savings badge only from `annotateNotable`, and a direct-booking action. Selected row is `bg-raised` with a cyan left edge.
- **Price calendar:** builds on `.trip-calendar`. Weekend tint marks the day of the week, not price. Any price shown must come from a real search result, never interpolated.
- **Route map:** decorative SVG of origin and destination airports with a great-circle arc. It does not imply a routing or a price.

## Price calendar contract (issue #118)

`PriceCalendar({ query, depart, ret?, today, cells, obs })` in `src/components/price-calendar.tsx`, with the pure month builder `calendarMonth` / `calendarMonths` in `src/lib/deals/price-calendar.ts`. Matches the desktop rail "Price calendar" in Figma 2:2 (`desktop.png`). It supersedes the "Price calendar" bullet above; Team C reuses the same component on mobile.

- **Data:** only the date-matrix `Observation`s the page already holds (`seenObs`). It spends no searches. Each departure day shows the lowest fare seen for it across the return dates checked, and links to `/search` for that exact date pair (same URL shape as the date grid).
- **States, never colour alone:** priced (`bg-raised`, price text); searched with no flights ("none", dashed); not checked ("–", dashed); outside the ±7-day window, past, or beyond the booking horizon (inert, no border). Every day has a full accessible name: date, your-trip role, price, return date and nights, price coverage, `dataKind`, freshness, and comparison status.
- **Your dates:** departure and return are filled cyan (`bg-accent text-on-accent`, `aria-current="date"`); nights between use `bg-accent-soft`.
- **Lowest marker:** bold `text-accent-strong`, only among prices `comparable()` with the original trip (same currency, data kind, known and equal price coverage, same sources). Non-comparable prices carry `*` and the legend explains it. The warm `saving` accent is **not** used: this is a comparison of observed fares, not `annotateNotable`.
- **Prices are never rounded:** whole fares drop `.00`, cents are kept.
- Month navigation covers only months that contain a departure day in the window. Cells are at least 44px high; the panel is `rounded-panel`, `p-4 sm:p-5`, `text-title` heading.
- Dev fixture: `/dev/price-calendar-preview` (404 in production). Screenshots: `docs/design/screenshots/118-price-calendar-{1440,390}.png`.
