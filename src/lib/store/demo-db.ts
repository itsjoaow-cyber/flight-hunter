import "server-only";
import { googleFlightsUrl } from "@/lib/providers/types";
import type { Deal, SearchInput } from "@/lib/types";
import { emptyDb, newInviteCode, type MemDb } from "./memory";

export const DEMO_PERSONAS = [
  { id: "00000000-0000-4000-8000-00000000a1a1", displayName: "Ana (demo)", blurb: "Owns the “Lisbon crew” group" },
  { id: "00000000-0000-4000-8000-00000000b2b2", displayName: "Ben (demo)", blurb: "Member of “Lisbon crew”" },
  { id: "00000000-0000-4000-8000-00000000c3c3", displayName: "Cleo (demo)", blurb: "No groups yet: try joining with an invite code" },
];
const [ANA, BEN] = DEMO_PERSONAS.map((p) => p.id);
const GROUP = "00000000-0000-4000-8000-0000000000a1";

function day(offset: number) {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
}

function sampleDeal(destination: string, price: number, offset: number, nights: number, stops: number): Deal {
  const depart = day(offset);
  const ret = day(offset + nights);
  return {
    id: `demo:seed-${destination}-${offset}`,
    provider: "demo",
    providerName: "Demo data",
    dataKind: "sample",
    origin: "LIS",
    destination,
    departDate: depart,
    returnDate: ret,
    priceTotal: price,
    priceIsEstimate: false,
    currency: "EUR",
    adults: 1,
    cabin: "economy",
    stops,
    durationMinutes: 300 + stops * 120,
    carrier: "Sample Air",
    fetchedAt: new Date().toISOString(),
    bookingUrl: googleFlightsUrl("LIS", destination, depart, ret),
    bookingLabel: "Search real fares on Google Flights",
  };
}

function seed(): MemDb {
  const db = emptyDb();
  for (const p of DEMO_PERSONAS) db.users.set(p.id, { id: p.id, displayName: p.displayName });
  const created = new Date().toISOString();
  db.groups.set(GROUP, { id: GROUP, name: "Lisbon crew", createdBy: ANA, createdAt: created, inviteCode: newInviteCode() });
  db.members.push({ groupId: GROUP, userId: ANA, role: "owner" }, { groupId: GROUP, userId: BEN, role: "member" });

  const params: SearchInput = {
    origin: "LIS",
    destinations: ["RAK", "ATH"],
    dateMode: "flexible",
    windowStart: day(20),
    windowEnd: day(50),
    tripMin: 3,
    tripMax: 5,
    oneWay: false,
    adults: 1,
    cabin: "economy",
    currency: "EUR",
    directOnly: false,
  };
  const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"];
  db.searches.set(ids[0], { id: ids[0], ownerId: ANA, groupId: GROUP, name: "Spring long weekend", params, createdAt: created });
  db.deals.set(ids[1], { id: ids[1], ownerId: ANA, groupId: GROUP, deal: sampleDeal("RAK", 118, 24, 4, 0), note: "Sunny + cheap?", createdAt: created });
  db.deals.set(ids[2], { id: ids[2], ownerId: BEN, groupId: GROUP, deal: sampleDeal("ATH", 164, 31, 5, 1), note: null, createdAt: created });
  db.reactions.set(`${ids[1]}:${BEN}`, 1);
  db.reactions.set(`${ids[1]}:${ANA}`, 1);
  return db;
}

const g = globalThis as unknown as { __fhDemoDb?: MemDb };
export function demoDb(): MemDb {
  return (g.__fhDemoDb ??= seed());
}
