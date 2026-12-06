import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FareRow } from "@/components/fare-row";
import type { Deal } from "@/lib/types";

export const metadata: Metadata = { title: "Fare row preview (dev)", robots: { index: false } };

/**
 * Development-only visual fixture for the Concept C fare row (Figma Components 2:147, desktop
 * Deal feed 2:2). Every value is a fixture, not a quote; each row shows the badge its data kind earns.
 */
export default async function FareRowPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  const now = new Date();
  const base: Deal = {
    id: "fx", provider: "demo", providerName: "Fixture", dataKind: "sample", origin: "JFK", destination: "LIS",
    departDate: "2027-01-22", returnDate: "2027-01-31", departTime: "22:15", arriveTime: "10:30", arriveDayOffset: 1,
    durationMinutes: 435, stops: 0, priceTotal: 412, priceIsEstimate: false, currency: "USD", adults: 2, cabin: "economy",
    carrier: "TAP Air Portugal", flightNumbers: ["TP 202"], fetchedAt: new Date(now.getTime() - 4 * 60_000).toISOString(), bookingUrl: "", bookingLabel: "",
  };
  const rows: { label: string; deal: Deal; selected?: boolean }[] = [
    { label: "Sample (demo mode), selected", deal: base, selected: true },
    {
      label: "Live, fare-only, verified saving",
      deal: { ...base, id: "fx2", provider: "duffel", providerName: "Fixture supplier", dataKind: "live", priceEvidence: "current_quote", priceCoverage: "fare_only", carrier: "JetBlue", flightNumbers: ["B6 1622"], destination: "AUA", departTime: "08:05", arriveTime: "12:40", arriveDayOffset: 0, durationMinutes: 275, priceTotal: 286, notable: { percentBelow: 14, baselineMedian: 333, sampleSize: 6, basis: "6 fixture results on this route" } },
    },
    {
      label: "Cached, one stop, return from another airport",
      deal: { ...base, id: "fx3", provider: "travelpayouts", providerName: "Fixture cache", dataKind: "cached", carrier: "Icelandair", flightNumbers: ["FI 614", "FI 342"], destination: "LIS", departTime: "20:35", arriveTime: "06:10", durationMinutes: 575, stops: 1, priceTotal: 339, priceIsEstimate: true, returnOrigin: "OPO" },
    },
    {
      label: "Sandbox, all-in, one-way, no times",
      deal: { ...base, id: "fx4", provider: "duffel", providerName: "Fixture sandbox", dataKind: "test", priceCoverage: "all_in", carrier: "United", flightNumbers: ["UA 1806"], origin: "EWR", returnDate: undefined, departTime: undefined, arriveTime: undefined, durationMinutes: 590, stops: 2, priceTotal: 368, connectionProtection: "protected" },
    },
  ];
  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      <div>
        <h1 className="text-display">Fare row preview</h1>
        <p className="mt-1 text-body text-muted">Concept C fare row. Fixture values only, not quotes.</p>
      </div>
      <section aria-labelledby="feed" className="rounded-panel border border-line bg-surface p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="feed" className="text-title">Deal feed</h2>
          <span className="text-label text-muted">{rows.length} fixtures</span>
        </div>
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.deal.id} aria-label={r.label}>
              <FareRow deal={r.deal} selected={r.selected} href="#" />
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="feed-516" className="w-fit min-w-0 max-w-full rounded-panel border border-line bg-surface p-5">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2 id="feed-516" className="text-title">Desktop feed at Figma width</h2>
          <span className="text-label text-muted">516px rows, Deal feed 2:2</span>
        </div>
        <ul className="grid w-[516px] max-w-full gap-2" data-figma-feed>
          {rows.map((r) => (
            <li key={r.deal.id} aria-label={`${r.label} (516px feed)`}>
              <FareRow deal={r.deal} selected={r.selected} href="#" />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
