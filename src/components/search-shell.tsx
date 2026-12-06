/**
 * Concept C desktop shell for result pages (docs/design/concept-c.md, "Desktop shell").
 *
 * Below `lg` (1024px) only `root` (a single column), `main` and the header apply, and the rail is not rendered.
 * From `lg` to `xl` the rail folds under the results as two cards side by side.
 * From `xl` (1280px) there are three panels: search (left), results (centre, fluid) and rail (right). The shell
 * widens past the site's `max-w-6xl` container, centred and kept inside the viewport.
 *
 * The left panel is the page's own search disclosure (`SearchPanel`), placed by `panel`. The header wrappers use
 * `xl:contents` so their children become grid items here.
 */
export const shell = {
  root: [
    "grid gap-6",
    "xl:relative xl:w-[min(90rem,calc(100vw-3rem))] xl:ml-[calc(50%-min(45rem,50vw-1.5rem))]",
    "xl:grid-cols-[20rem_minmax(0,1fr)_20rem] xl:grid-rows-[auto_auto_1fr] xl:gap-x-6 xl:gap-y-4",
    "2xl:grid-cols-[23rem_minmax(0,1fr)_22rem]",
  ].join(" "),
  /** Page title: centre column, first row. */
  title: "xl:col-start-2 xl:row-start-1",
  /** Search disclosure: left column across all rows. */
  panel: "xl:col-start-1 xl:row-span-3 xl:row-start-1 xl:w-auto xl:max-w-none xl:self-start",
  /** Trip chips and searched places: centre column, second row. */
  meta: "xl:col-start-2 xl:row-start-2",
  /** Notices, date grid, results: centre column, last row. */
  main: "grid min-w-0 content-start gap-6 xl:col-start-2 xl:row-start-3",
  /** Route map and trip summary: hidden on phones, under the results at lg, right column at xl. */
  rail: "hidden gap-4 lg:grid lg:grid-cols-2 lg:items-start xl:col-start-3 xl:row-span-3 xl:row-start-1 xl:grid-cols-1 xl:self-start",
} as const;
