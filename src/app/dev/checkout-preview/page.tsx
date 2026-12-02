import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DealCard } from "@/components/deal-card";
import type { BookingCheck } from "@/lib/providers/serpapi";
import type { Deal } from "@/lib/types";
import { Preview } from "./preview";

export const metadata: Metadata = { title: "Checkout preview (dev)", robots: { index: false } };

/**
 * Development-only visual fixture for result cards and the airline booking check, built from the
 * NYC→AUA itinerary recorded on 2026-12-01. Lets design work happen without spending live searches.
 */
export default async function CheckoutPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  const now = new Date();
  const checkedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 2 * 60_000).toISOString();
  const deal: Deal = {
    id: "preview", provider: "demo", providerName: "Recorded fixture", dataKind: "sample", origin: "JFK", destination: "AUA",
    departDate: "2027-03-05", returnDate: "2027-03-08", departTime: "07:46", arriveTime: "16:37", durationMinutes: 531, stops: 1,
    priceTotal: 627, priceIsEstimate: false, currency: "USD", market: "us", adults: 2, cabin: "economy", carrier: "American",
    flightNumbers: ["AA 1444", "AA 616"], fetchedAt: checkedAt, bookingUrl: "", bookingLabel: "",
  } as Deal;
  const check: BookingCheck = {
    checkedAt, expiresAt, currency: "USD", market: "us", adults: 2, searchedPrice: 638, notes: ["Recorded fixture: not a live quote."],
    segments: [
      { flight: "AA 1444", airline: "American", from: "JFK", to: "CLT", depart: "2027-03-05 07:46", arrive: "2027-03-05 10:02" },
      { flight: "AA 616", airline: "American", from: "CLT", to: "AUA", depart: "2027-03-05 12:15", arrive: "2027-03-05 16:37" },
      { flight: "AA 1293", airline: "American", from: "AUA", to: "MIA", depart: "2027-03-08 15:45", arrive: "2027-03-08 18:50" },
      { flight: "AA 1357", airline: "American", from: "MIA", to: "JFK", depart: "2027-03-08 20:05", arrive: "2027-03-08 22:59" },
    ],
    options: [
      { seller: "American", airline: true, fareBrand: "Basic Economy", price: 627, baggage: ["1 free carry-on", "1st checked bag: 40 USD"], terms: ["No changes", "No refunds"], handoffToken: "preview-not-a-real-token" },
      { seller: "American", airline: true, fareBrand: "Main Cabin", price: 827, baggage: ["1 free carry-on", "1st checked bag: 40 USD"], terms: ["Changes allowed", "No refunds"], handoffToken: "preview-not-a-real-token" },
      { seller: "American", airline: true, fareBrand: "Main Plus", price: 1147, baggage: ["1 free carry-on", "1 free checked bag"], terms: ["Changes allowed"], handoffToken: "preview-not-a-real-token" },
      { seller: "COPA", airline: true, fareBrand: "Economy Basic", price: 1190, baggage: ["1 carry-on"], terms: ["Fixture: shows the prefilled-search label"], handoffToken: "preview-not-a-real-token" },
      { seller: "JetBlue", airline: true, fareBrand: "Blue", price: 1240, baggage: ["1 carry-on"], terms: ["Fixture: shows the not-yet-tested label"], handoffToken: "preview-not-a-real-token" },
      { seller: "Example Travel Agency", airline: false, price: 610, baggage: [], terms: [] },
    ],
  };
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <h1 className="text-2xl font-bold">Checkout preview <span className="text-sm font-normal text-muted">(development fixture, not live)</span></h1>
      <DealCard deal={deal} ribbon="Lowest price found" />
      <Preview check={check} expired={false} />
      <h2 className="text-xl font-bold">Expired state</h2>
      <Preview check={check} expired />
    </div>
  );
}
