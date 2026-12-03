import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Discovery } from "@/components/discovery";
import type { ExploreLead } from "@/lib/providers/serpapi";
import { withPhotos } from "@/lib/destinations/photos";

export const metadata: Metadata = { title: "Discovery preview (dev)", robots: { index: false } };

// Leads shaped like the NYC → Anywhere response recorded on 2026-12-01 (prices are fixture values, not quotes).
const L = (destination: string, name: string, country: string, departDate: string, returnDate: string, price: number, stops: number, durationMinutes: number, airline: string): ExploreLead =>
  ({ destination, name, country, departDate, returnDate, price, currency: "USD", stops, durationMinutes, airline });
const LEADS: ExploreLead[] = [
  L("DTW", "Detroit", "United States", "2027-03-04", "2027-03-07", 213, 0, 123, "Frontier"),
  L("AUA", "Aruba", "Aruba", "2027-03-05", "2027-03-08", 627, 1, 531, "American"),
  L("LIS", "Lisbon", "Portugal", "2027-03-11", "2027-03-14", 702, 0, 405, "TAP Air Portugal"),
  L("SJU", "San Juan", "Puerto Rico", "2027-03-06", "2027-03-08", 388, 0, 235, "JetBlue"),
  L("KEF", "Reykjavík", "Iceland", "2027-03-12", "2027-03-15", 541, 0, 330, "Icelandair"),
  L("MCO", "Orlando", "United States", "2027-03-05", "2027-03-08", 270, 0, 160, "Frontier"),
];

export default function DiscoveryPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  const query = "origin=NYC&to=ANY&dateMode=flexible&from=2027-03-01&until=2027-03-31&tripMin=2&tripMax=3&adults=2&cabin=economy&currency=USD";
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted">Development fixture: not live prices.</p>
      <Discovery leads={withPhotos(LEADS)} homeCountry="United States" adults={2} query={query} searchBase={{ origin: "NYC", adults: "2", cabin: "economy", currency: "USD" }} monthNote="fixture" />
    </div>
  );
}
