/** A destination photo as sent to the browser. `scope` says how specific it is (city, state/province, country, global). */
export interface DataPhoto {
  src: string;
  photographer: string;
  page: string;
  scope: "city" | "region" | "country" | "global";
}
