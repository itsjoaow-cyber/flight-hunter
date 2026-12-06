import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PriceCalendar } from "@/components/price-calendar";
import { cellKey, matrixCells, presetFlex, type Observation } from "@/lib/deals/date-matrix";

export const metadata: Metadata = { title: "Price calendar preview (dev)", robots: { index: false } };

// Fixture observations for NYC → LIS, 22–31 Jan 2027 (fixture values, not quotes). Gaps are deliberate:
// unchecked days, a "no flights" day, a fare with cents and one fare from a different source set (not compared).
const o = (price: number, extra: Partial<Observation> = {}): Observation => ({
  price, currency: "USD", dataKind: "live", priceCoverage: "all_in", observedAt: new Date(Date.now() - 20 * 60_000).toISOString(), sources: "duffel,serpapi", ...extra,
});
const DEPART = "2027-01-22";
const RET = "2027-01-31";
const TODAY = "2027-01-02";
const OBS: Record<string, Observation> = {
  [cellKey({ depart: DEPART, ret: RET })]: o(498),
  [cellKey({ depart: "2027-01-15", ret: "2027-01-25" })]: o(470),
  [cellKey({ depart: "2027-01-16", ret: "2027-01-26" })]: o(521.4),
  [cellKey({ depart: "2027-01-18", ret: "2027-01-28" })]: o(412),
  [cellKey({ depart: "2027-01-19", ret: "2027-01-29" })]: o(433),
  [cellKey({ depart: "2027-01-20", ret: "2027-01-30" })]: o(0, { none: true }),
  [cellKey({ depart: "2027-01-21", ret: "2027-01-31" })]: o(455),
  [cellKey({ depart: "2027-01-23", ret: "2027-02-01" })]: o(571),
  [cellKey({ depart: "2027-01-24", ret: "2027-02-02" })]: o(389, { sources: "duffel" }),
  [cellKey({ depart: "2027-01-26", ret: "2027-02-04" })]: o(425),
};

export default function PriceCalendarPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  const cells = matrixCells(DEPART, RET, presetFlex(7, "both"), TODAY);
  const query = `origin=NYC&to=LIS&dateMode=exact&depart=${DEPART}&return=${RET}&adults=2&cabin=economy&currency=USD`;
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted">Development fixture: not live prices.</p>
      <div className="w-[360px] max-w-full">
        <PriceCalendar query={query} depart={DEPART} ret={RET} today={TODAY} cells={cells} obs={OBS} />
      </div>
    </div>
  );
}
