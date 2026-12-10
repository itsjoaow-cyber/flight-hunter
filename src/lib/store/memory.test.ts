import { beforeEach, describe, expect, it } from "vitest";
import type { Deal, SearchInput } from "@/lib/types";
import { MemoryStore, emptyDb, type MemDb } from "./memory";
import { AuthzError } from "./policy";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const C = "00000000-0000-4000-8000-00000000000c";

const params: SearchInput = {
  origin: "LIS", destinations: ["BCN"], dateMode: "exact", departDate: "2027-01-10", oneWay: true,
  adults: 1, cabin: "economy", currency: "EUR", directOnly: false,
};
const deal = { id: "demo:x", origin: "LIS", destination: "BCN", priceTotal: 50, currency: "EUR" } as Deal;

let db: MemDb;
let a: MemoryStore, b: MemoryStore, c: MemoryStore;
let groupId: string;

beforeEach(async () => {
  db = emptyDb();
  for (const id of [A, B, C]) db.users.set(id, { id, displayName: id.slice(-1) });
  a = new MemoryStore(db, A);
  b = new MemoryStore(db, B);
  c = new MemoryStore(db, C);
  groupId = (await a.createGroup("Crew")).id;
  const code = (await a.getGroup(groupId))!.inviteCode!;
  await b.joinGroup(code);
});

const denied = (p: Promise<unknown>) => expect(p).rejects.toBeInstanceOf(AuthzError);

describe("private data", () => {
  it("is invisible to other users, even by direct id", async () => {
    const s = await a.saveSearch("mine", params, null);
    const d = await a.saveDeal(deal, null, null);
    expect(await b.listSearches()).toEqual([]);
    expect(await b.listDeals()).toEqual([]);
    expect(await b.getDeal(d.id)).toBeNull();
    await denied(b.deleteSearch(s.id));
    await denied(b.deleteDeal(d.id));
    expect(db.searches.has(s.id)).toBe(true);
  });

  it("group members can't see each other's private items either", async () => {
    const d = await a.saveDeal(deal, null, null);
    expect(await b.getDeal(d.id)).toBeNull();
  });

  it("alerts are owner-only", async () => {
    const al = await a.createAlert("x", params, 40);
    expect(await b.listAlerts()).toEqual([]);
    await denied(b.recordAlertCheck(al.id, 10));
    await denied(b.deleteAlert(al.id));
  });

  it("rejects malformed ids without leaking", async () => {
    expect(await a.getDeal("../../etc")).toBeNull();
    await denied(a.deleteSearch("not-a-uuid"));
  });
});

describe("group data", () => {
  it("is visible to members and hidden from non-members", async () => {
    const d = await a.saveDeal(deal, groupId, "hi");
    expect((await b.getDeal(d.id))?.note).toBe("hi");
    expect(await c.getDeal(d.id)).toBeNull();
    expect(await c.getGroup(groupId)).toBeNull();
  });

  it("non-members can't share into a group or react", async () => {
    await denied(c.saveDeal(deal, groupId, null));
    await denied(c.saveSearch("x", params, groupId));
    const d = await a.saveDeal(deal, groupId, null);
    await denied(c.react(d.id, 1));
  });

  it("reactions only work on group deals", async () => {
    const priv = await a.saveDeal(deal, null, null);
    await denied(a.react(priv.id, 1));
    const g = await a.saveDeal(deal, groupId, null);
    await b.react(g.id, 1);
    await a.react(g.id, -1);
    await a.react(g.id, 1);
    expect((await a.getDeal(g.id))?.score).toBe(2);
    await b.react(g.id, null);
    expect((await a.getDeal(g.id))?.score).toBe(1);
  });

  it("members can delete their own group items but not others'; admins can moderate", async () => {
    const byA = await a.saveDeal(deal, groupId, null);
    const byB = await b.saveDeal(deal, groupId, null);
    await denied(b.deleteDeal(byA.id));
    await b.deleteDeal(byB.id);
    await a.deleteDeal(byA.id); // owner
    expect(db.deals.size).toBe(0);
  });

  it("removed members lose access immediately", async () => {
    const d = await a.saveDeal(deal, groupId, null);
    await a.removeMember(groupId, B);
    expect(await b.getDeal(d.id)).toBeNull();
    expect(await b.listGroups()).toEqual([]);
  });
});

describe("roles and invites", () => {
  it("only owner/admin see and rotate the invite code", async () => {
    expect((await b.getGroup(groupId))!.inviteCode).toBeUndefined();
    await denied(b.rotateInvite(groupId));
    const old = (await a.getGroup(groupId))!.inviteCode!;
    const fresh = await a.rotateInvite(groupId);
    expect(fresh).not.toBe(old);
    await denied(c.joinGroup(old));
    await c.joinGroup(fresh);
    expect((await c.getGroup(groupId))!.myRole).toBe("member");
  });

  it("only the owner changes roles, and the owner can't be demoted or removed", async () => {
    await denied(b.setRole(groupId, B, "admin"));
    await a.setRole(groupId, B, "admin");
    expect((await b.getGroup(groupId))!.inviteCode).toBeDefined();
    await denied(b.setRole(groupId, A, "member"));
    await denied(b.removeMember(groupId, A));
    await denied(a.removeMember(groupId, A)); // owner can't leave
  });

  it("admins can remove members but not other admins", async () => {
    await c.joinGroup((await a.getGroup(groupId))!.inviteCode!);
    await a.setRole(groupId, B, "admin");
    await b.removeMember(groupId, C);
    await a.joinGroup((await a.getGroup(groupId))!.inviteCode!); // no-op for existing member
    await c.joinGroup((await a.getGroup(groupId))!.inviteCode!);
    await a.setRole(groupId, C, "admin");
    await denied(b.removeMember(groupId, C));
  });

  it("members can leave on their own", async () => {
    await b.removeMember(groupId, B);
    expect(await b.getGroup(groupId)).toBeNull();
  });

  it("joining twice doesn't duplicate membership", async () => {
    const code = (await a.getGroup(groupId))!.inviteCode!;
    await b.joinGroup(code);
    expect((await a.getGroup(groupId))!.memberCount).toBe(2);
  });
});

describe("price tracking", () => {
  const obs = (targetType: "alert" | "search", targetId: string, priceTotal = 30) => ({
    targetType, targetId, priceTotal, currency: "EUR", dataKind: "sample" as const, priceCoverage: "fare_only" as const, provider: "demo", adults: 1, departDate: "2027-01-10", returnDate: null,
  });

  it("observations attach only to the user's own alert or private search, and stay owner-only", async () => {
    const al = await a.createAlert("x", params, 40);
    const s = await a.saveSearch("mine", params, null);
    await a.recordObservation(obs("alert", al.id));
    await a.recordObservation(obs("search", s.id, 25));
    expect((await a.listObservations(s.id)).map((o) => o.priceTotal)).toEqual([25]);
    expect(await b.listObservations(al.id)).toEqual([]);
    await denied(b.recordObservation(obs("alert", al.id)));
    await denied(b.recordObservation(obs("search", s.id)));
    await denied(a.recordObservation(obs("search", al.id))); // wrong target type
  });

  it("group saved searches can't carry personal price history, even for members", async () => {
    const g = await a.saveSearch("crew", params, groupId);
    await denied(a.recordObservation(obs("search", g.id)));
    await denied(b.recordObservation(obs("search", g.id)));
  });

  it("history is newest first and deleted with its target", async () => {
    const al = await a.createAlert("x", params, 40);
    await a.recordObservation(obs("alert", al.id, 30));
    await a.recordObservation(obs("alert", al.id, 20));
    expect((await a.listObservations(al.id)).map((o) => o.priceTotal)).toEqual([20, 30]);
    await a.createNotification({ alertId: al.id, priceTotal: 20, currency: "EUR", dataKind: "sample" });
    await a.deleteAlert(al.id);
    expect(db.observations).toEqual([]);
    expect(db.notifications).toEqual([]);
  });

  it("notifications are owner-only and only the owner can mark them read", async () => {
    const al = await a.createAlert("x", params, 40);
    await denied(b.createNotification({ alertId: al.id, priceTotal: 20, currency: "EUR", dataKind: "sample" }));
    const n = await a.createNotification({ alertId: al.id, priceTotal: 20, currency: "EUR", dataKind: "sample" });
    expect(n.priceCoverage).toBe("unknown");
    expect((await a.listNotifications())[0].priceCoverage).toBe("unknown");
    expect(await b.listNotifications()).toEqual([]);
    await denied(b.markNotificationsRead(n.id));
    await b.markNotificationsRead(); // "all" touches only B's own (none)
    expect((await a.listNotifications())[0].readAt).toBeNull();
    await a.markNotificationsRead(n.id);
    expect((await a.listNotifications(al.id))[0].readAt).not.toBeNull();
  });
});

describe("discovery deals", () => {
  const base = {
    scopeKey: "k", origin: "EWR", destination: "LIS", departDate: "2027-01-10", returnDate: "2027-01-17", adults: 1, cabin: "economy",
    currency: "USD", market: "us", stops: 0, exceptional: false,
    cached: { price: 398, fetchedAt: "2026-12-07T09:00:00Z", priceCoverage: "fare_only" as const, bookingUrl: "https://www.aviasales.com/x" },
    firstSeenAt: "2026-12-07T09:00:00Z", updatedAt: "2026-12-07T09:00:00Z", expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  };
  const live = { price: 390, isEstimate: true, checkedAt: "2026-12-07T09:30:00Z", priceCoverage: "fare_only" as const };

  it("every user sees the same published verified deals, and never unpublished, expired or cached-only ones by default", async () => {
    db.discoveryDeals.push(
      { ...base, id: "v", status: "verified", live, published: true },
      { ...base, id: "u", status: "verified", live, published: false },
      { ...base, id: "e", status: "verified", live, published: true, expiresAt: new Date(Date.now() - 1000).toISOString() },
      { ...base, id: "c", status: "cached", published: true },
    );
    for (const store of [a, b, c]) expect((await store.listDiscoveryDeals()).map((d) => d.id)).toEqual(["v"]);
  });
});
