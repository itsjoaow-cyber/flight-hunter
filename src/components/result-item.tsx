import type { ReactNode } from "react";
import type { Deal } from "@/lib/types";
import { DealCardBody, dealCardFrame } from "./deal-card";
import { FareRowBody } from "./fare-row";

/**
 * One search result: the `DealCard` look below `xl` and the Concept C `FareRow` from `xl` (1280px), where results sit
 * in the narrower centre panel of the desktop shell (docs/design/concept-c.md, "Results list").
 *
 * Only the presentational bodies are swapped, with CSS (`display: none` also removes the hidden one from the
 * accessibility tree). `aside` (booking checks) and `footer` (save) render once, in the same tree position at every
 * width, so their ids stay unique, a check in progress survives a resize, and no request is ever duplicated.
 */
export function ResultItem({ deal, ribbon, href, aside, footer }: { deal: Deal; ribbon?: string; href?: string; aside?: ReactNode; footer?: ReactNode }) {
  return (
    <article className={`${dealCardFrame(ribbon)} ${resultItemDesktop}`}>
      <div className="xl:hidden" data-result-view="card">
        <DealCardBody deal={deal} href={href} ribbon={ribbon} />
      </div>
      <div className="@container hidden xl:block" data-result-view="row">
        <FareRowBody deal={deal} href={href} ribbon={ribbon} />
      </div>
      {aside && <div className="mt-3">{aside}</div>}
      {footer && <div className="mt-3">{footer}</div>}
    </article>
  );
}

/** `FareRow` chrome from `xl`, layered over the card frame (later utilities win at that breakpoint). */
export const resultItemDesktop = "xl:h-auto xl:rounded-control xl:px-4 xl:py-3 xl:shadow-none xl:hover:border-line-strong";
