import { randomBytes, randomUUID } from "node:crypto";
import type {
  Deal, Group, GroupDetail, NewNotification, NewObservation, PriceAlert, PriceCoverage, PriceNotification, PriceObservation, Role, SavedDeal, SavedSearch, SearchInput,
} from "@/lib/types";
import type { DiscoveryDealRecord } from "@/lib/discovery/types";
import { publishCachedAllowed } from "@/lib/discovery/visibility";
import { memoryDiscoveryDeals } from "./discovery";
import { AuthzError, assertId, can } from "./policy";
import type { DataStore } from "./types";

interface MemGroup extends Group {
  inviteCode: string;
}
export interface MemDb {
  users: Map<string, { id: string; displayName: string }>;
  groups: Map<string, MemGroup>;
  members: { groupId: string; userId: string; role: Role }[];
  searches: Map<string, SavedSearch>;
  deals: Map<string, SavedDeal>;
  reactions: Map<string, 1 | -1>; // `${dealId}:${userId}`
  alerts: Map<string, PriceAlert>;
  observations: PriceObservation[];
  notifications: PriceNotification[];
  /** Discovery deals, written only by the engine (service role in Supabase). Empty in demo mode. */
  discoveryDeals: DiscoveryDealRecord[];
}

export const newInviteCode = () => randomBytes(8).toString("base64url");

export function emptyDb(): MemDb {
  return { users: new Map(), groups: new Map(), members: [], searches: new Map(), deals: new Map(), reactions: new Map(), alerts: new Map(), observations: [], notifications: [], discoveryDeals: [] };
}

const now = () => new Date().toISOString();

/**
 * In-memory store for demo mode and tests. Enforces the same rules as the Supabase RLS policies.
 * shortcut: data lives in server memory and resets on restart; demo mode only, never production data.
 */
export class MemoryStore implements DataStore {
  constructor(
    private db: MemDb,
    private userId: string,
  ) {}

  private role(groupId: string | null): Role | undefined {
    if (!groupId) return undefined;
    return this.db.members.find((m) => m.groupId === groupId && m.userId === this.userId)?.role;
  }

  private visibleSearch(id: string): SavedSearch {
    assertId(id);
    const s = this.db.searches.get(id);
    if (!s || !can.viewItem(s, this.userId, this.role(s.groupId))) throw new AuthzError("not_found");
    return s;
  }

  private withReactions(d: SavedDeal): SavedDeal {
    let score = 0;
    for (const [k, v] of this.db.reactions) if (k.startsWith(`${d.id}:`)) score += v;
    return {
      ...d,
      score,
      myReaction: this.db.reactions.get(`${d.id}:${this.userId}`) ?? null,
      ownerName: this.db.users.get(d.ownerId)?.displayName,
    };
  }

  async listSearches() {
    return [...this.db.searches.values()].filter((s) => s.groupId == null && s.ownerId === this.userId).reverse();
  }

  async saveSearch(name: string, params: SearchInput, groupId: string | null) {
    if (groupId) {
      assertId(groupId);
      if (!can.shareToGroup(this.role(groupId))) throw new AuthzError("not_found");
    }
    const s: SavedSearch = { id: randomUUID(), ownerId: this.userId, groupId, name, params, createdAt: now() };
    this.db.searches.set(s.id, s);
    return s;
  }

  async deleteSearch(id: string) {
    const s = this.visibleSearch(id);
    if (!can.deleteItem(s, this.userId, this.role(s.groupId))) throw new AuthzError("forbidden");
    this.db.searches.delete(id);
    this.db.observations = this.db.observations.filter((o) => o.targetId !== id);
  }

  async listDeals() {
    return [...this.db.deals.values()]
      .filter((d) => d.groupId == null && d.ownerId === this.userId)
      .reverse()
      .map((d) => this.withReactions(d));
  }

  async getDeal(id: string) {
    try {
      assertId(id);
    } catch {
      return null;
    }
    const d = this.db.deals.get(id);
    if (!d || !can.viewItem(d, this.userId, this.role(d.groupId))) return null;
    return this.withReactions(d);
  }

  async saveDeal(deal: Deal, groupId: string | null, note: string | null) {
    if (groupId) {
      assertId(groupId);
      if (!can.shareToGroup(this.role(groupId))) throw new AuthzError("not_found");
    }
    const d: SavedDeal = { id: randomUUID(), ownerId: this.userId, groupId, deal, note, createdAt: now() };
    this.db.deals.set(d.id, d);
    return this.withReactions(d);
  }

  async deleteDeal(id: string) {
    const d = await this.getDeal(id);
    if (!d) throw new AuthzError("not_found");
    if (!can.deleteItem(d, this.userId, this.role(d.groupId))) throw new AuthzError("forbidden");
    this.db.deals.delete(id);
    for (const k of [...this.db.reactions.keys()]) if (k.startsWith(`${id}:`)) this.db.reactions.delete(k);
  }

  async react(dealId: string, value: 1 | -1 | null) {
    const d = await this.getDeal(dealId);
    if (!d || !d.groupId || !can.react(this.role(d.groupId))) throw new AuthzError("not_found");
    const k = `${dealId}:${this.userId}`;
    if (value == null) this.db.reactions.delete(k);
    else this.db.reactions.set(k, value);
  }

  async listGroups() {
    return this.db.members
      .filter((m) => m.userId === this.userId)
      .map((m) => {
        const g = this.db.groups.get(m.groupId)!;
        return {
          id: g.id,
          name: g.name,
          createdBy: g.createdBy,
          createdAt: g.createdAt,
          myRole: m.role,
          memberCount: this.db.members.filter((x) => x.groupId === g.id).length,
        };
      });
  }

  async getGroup(id: string): Promise<GroupDetail | null> {
    try {
      assertId(id);
    } catch {
      return null;
    }
    const role = this.role(id);
    const g = this.db.groups.get(id);
    if (!g || !role) return null;
    const members = this.db.members
      .filter((m) => m.groupId === id)
      .map((m) => ({ userId: m.userId, role: m.role, displayName: this.db.users.get(m.userId)?.displayName ?? "Traveller" }));
    return {
      id: g.id,
      name: g.name,
      createdBy: g.createdBy,
      createdAt: g.createdAt,
      myRole: role,
      memberCount: members.length,
      members,
      searches: [...this.db.searches.values()].filter((s) => s.groupId === id).reverse(),
      deals: [...this.db.deals.values()]
        .filter((d) => d.groupId === id)
        .map((d) => this.withReactions(d))
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
      inviteCode: can.manageInvites(role) ? g.inviteCode : undefined,
    };
  }

  async createGroup(name: string) {
    const g: MemGroup = { id: randomUUID(), name, createdBy: this.userId, createdAt: now(), inviteCode: newInviteCode() };
    this.db.groups.set(g.id, g);
    this.db.members.push({ groupId: g.id, userId: this.userId, role: "owner" });
    return { id: g.id, name: g.name, createdBy: g.createdBy, createdAt: g.createdAt };
  }

  async joinGroup(code: string) {
    const g = [...this.db.groups.values()].find((x) => x.inviteCode === code);
    if (!g) throw new AuthzError("not_found", "That invite code is invalid or has been replaced");
    if (!this.role(g.id)) this.db.members.push({ groupId: g.id, userId: this.userId, role: "member" });
    return { id: g.id, name: g.name, createdBy: g.createdBy, createdAt: g.createdAt };
  }

  async rotateInvite(groupId: string) {
    assertId(groupId);
    const role = this.role(groupId);
    if (!role) throw new AuthzError("not_found");
    if (!can.manageInvites(role)) throw new AuthzError("forbidden");
    const g = this.db.groups.get(groupId)!;
    g.inviteCode = newInviteCode();
    return g.inviteCode;
  }

  async setRole(groupId: string, userId: string, role: Exclude<Role, "owner">) {
    assertId(groupId);
    const mine = this.role(groupId);
    if (!mine) throw new AuthzError("not_found");
    if (!can.changeRoles(mine)) throw new AuthzError("forbidden");
    const target = this.db.members.find((m) => m.groupId === groupId && m.userId === userId);
    if (!target || target.role === "owner") throw new AuthzError("forbidden");
    target.role = role;
  }

  async removeMember(groupId: string, userId: string) {
    assertId(groupId);
    const mine = this.role(groupId);
    if (!mine) throw new AuthzError("not_found");
    const target = this.db.members.find((m) => m.groupId === groupId && m.userId === userId);
    if (!target) throw new AuthzError("not_found");
    if (!can.removeMember(mine, target.role, userId === this.userId)) throw new AuthzError("forbidden");
    this.db.members = this.db.members.filter((m) => m !== target);
  }

  async listAlerts() {
    return [...this.db.alerts.values()].filter((a) => a.ownerId === this.userId).reverse();
  }

  async createAlert(name: string, params: SearchInput, maxPrice: number) {
    const a: PriceAlert = {
      id: randomUUID(),
      ownerId: this.userId,
      name,
      params,
      maxPrice,
      currency: params.currency,
      lastPrice: null,
      lastPriceCoverage: undefined,
      lastCheckedAt: null,
      triggeredAt: null,
      createdAt: now(),
    };
    this.db.alerts.set(a.id, a);
    return a;
  }

  private ownAlert(id: string) {
    assertId(id);
    const a = this.db.alerts.get(id);
    if (!a || a.ownerId !== this.userId) throw new AuthzError("not_found");
    return a;
  }

  async recordAlertCheck(id: string, lowest: number | null, priceCoverage: PriceCoverage = "unknown") {
    const a = this.ownAlert(id);
    a.lastPrice = lowest;
    a.lastPriceCoverage = lowest == null ? undefined : priceCoverage;
    a.lastCheckedAt = now();
    if (lowest != null && priceCoverage !== "unknown" && lowest <= a.maxPrice) a.triggeredAt = a.lastCheckedAt;
    return a;
  }

  async deleteAlert(id: string) {
    this.ownAlert(id);
    this.db.alerts.delete(id);
    // Mirrors ON DELETE CASCADE.
    this.db.observations = this.db.observations.filter((o) => o.targetId !== id);
    this.db.notifications = this.db.notifications.filter((n) => n.alertId !== id);
  }

  async recordObservation(o: NewObservation) {
    assertId(o.targetId);
    const target = o.targetType === "alert" ? this.db.alerts.get(o.targetId) : this.db.searches.get(o.targetId);
    const owned = target && { ownerId: target.ownerId, groupId: "groupId" in target ? target.groupId : null };
    if (!owned || !can.track(owned, this.userId)) throw new AuthzError("not_found");
    const row: PriceObservation = { ...o, priceCoverage: o.priceCoverage ?? "unknown", id: randomUUID(), ownerId: this.userId, observedAt: now() };
    this.db.observations.push(row);
    return row;
  }

  async listObservations(targetId: string, limit = 30) {
    return this.db.observations
      .filter((o) => o.targetId === targetId && can.ownRow(o, this.userId))
      .reverse()
      .slice(0, limit)
      .map((o) => ({ ...o, priceCoverage: o.priceCoverage ?? "unknown" }));
  }

  async createNotification(n: NewNotification) {
    this.ownAlert(n.alertId);
    const row: PriceNotification = { ...n, priceCoverage: n.priceCoverage ?? "unknown", id: randomUUID(), ownerId: this.userId, createdAt: now(), readAt: null };
    this.db.notifications.push(row);
    return row;
  }

  async listNotifications(alertId?: string) {
    return this.db.notifications
      .filter((n) => can.ownRow(n, this.userId) && (!alertId || n.alertId === alertId))
      .reverse()
      .slice(0, 50)
      .map((n) => ({ ...n, priceCoverage: n.priceCoverage ?? "unknown" }));
  }

  async markNotificationsRead(id?: string) {
    if (id !== undefined) assertId(id);
    const mine = this.db.notifications.filter((n) => can.ownRow(n, this.userId) && (id === undefined || n.id === id));
    if (id !== undefined && !mine.length) throw new AuthzError("not_found");
    const at = now();
    for (const n of mine) n.readAt ??= at;
  }

  async listDiscoveryDeals() {
    return memoryDiscoveryDeals(this.db.discoveryDeals, Date.now(), publishCachedAllowed());
  }
}
