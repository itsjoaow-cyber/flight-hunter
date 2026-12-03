/** The only query string our image optimizer accepts for Unsplash photos (next.config.ts remotePatterns). */
export const UNSPLASH_QUERY = "?w=1600&q=75&fit=crop&fm=jpg";

import type { ExploreLead } from "@/lib/providers/serpapi";

/** A lead ready to render: photos are required, so a caller that forgets withPhotos() fails to compile. */
export type PhotoLead = ExploreLead & { photo: DataPhoto };

/** A destination photo as sent to the browser. `scope` says how specific it is (city, state/province, country, global). */
export interface DataPhoto {
  src: string;
  photographer: string;
  page: string;
  scope: "city" | "region" | "country" | "global";
}
