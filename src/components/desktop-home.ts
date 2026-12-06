/**
 * Concept C desktop home composition (Figma frame 2:2, 1440×1024; docs/design/CONCEPT-C-MASTER.md).
 *
 * Every class here is `xl:`-prefixed (≥1280px), so phones and tablets keep their existing single-column home.
 * From `xl` the home becomes three columns under a title row: a 440px search panel on the left (Figma 2:176, x40),
 * a fluid centre column, and a ~332px right rail, with 16px gutters and 40px page margins at 1440.
 * The page renders the search form exactly once. The hero and its inner wrapper use `xl:contents`, so the title,
 * live badge and form panel become grid items here without duplicating any IDs.
 */
export const home = {
  root: [
    "grid gap-10",
    // Break out of the site's max-w-6xl container: 40px margins up to 1440, centred and capped at 1360px beyond it.
    "xl:relative xl:-mt-5.5 xl:w-[min(85rem,calc(100vw-5rem))] xl:ml-[calc(50%-min(42.5rem,50vw-2.5rem))]",
    "xl:grid-cols-[25rem_minmax(0,1fr)_18.75rem] xl:grid-rows-[auto_auto_1fr] xl:gap-x-4 xl:gap-y-4",
    "min-[90rem]:grid-cols-[27.5rem_minmax(0,1fr)_20.75rem]",
  ].join(" "),
  /** Hero section and its inner wrapper dissolve into the grid. */
  hero: "xl:contents",
  /** Photo, gradients, arc and credit: the mobile/tablet hero only. */
  heroArt: "xl:hidden",
  /** "Find flights": left column, title row. */
  title: "xl:col-start-1 xl:row-start-1 xl:self-end xl:text-left",
  /** Command search: x300 and 560px wide at 1440 (Figma 2:2), so it starts inside the left column's title row. */
  command: "xl:col-span-2 xl:col-start-1 xl:row-start-1 xl:flex xl:self-end xl:ml-[16.25rem] xl:w-[35rem] xl:max-w-[calc(100%-16.25rem)]",
  /** Live-prices badge: right column, title row. */
  badge: "xl:col-start-3 xl:row-start-1 xl:self-center xl:justify-self-end",
  /** Search form panel (Figma 2:176). */
  panel: "xl:col-start-1 xl:row-start-2 xl:self-start xl:rounded-panel xl:p-6",
  /** Signed-in groups and saved searches: under the search panel. */
  below: "xl:col-start-1 xl:row-start-3 xl:grid-cols-1 xl:content-start xl:self-start",
  /** Route card and deal feed (desktop); trip ideas and features below xl: centre column. */
  centre: "contents xl:col-start-2 xl:row-span-2 xl:row-start-2 xl:grid xl:content-start xl:gap-4",
  /** Right rail: one panel (calendar, Surprise me, fare chart, trip summary and CTA), then Weekend Hunter below the fold. */
  rail: "contents xl:col-start-3 xl:row-span-2 xl:row-start-2 xl:grid xl:content-start xl:gap-4",
} as const;
