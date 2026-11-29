import data from "@/data/airports.json";
import { createIndex, type AirportData } from "./index";

/** Server-side airport index (the browser lazy-loads the same JSON from /api/airports). */
export const airports = createIndex(data as unknown as AirportData);
