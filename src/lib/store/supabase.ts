import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type {
  DataKind, Deal, Group, GroupDetail, GroupSummary, NewNotification, NewObservation, PriceAlert, PriceCoverage, PriceNotification, PriceObservation, Role, SavedDeal, SavedSearch, SearchInput,
} from "@/lib/types";
import { publishCachedAllowed } from "@/lib/discovery/visibility";
import { readDiscoveryDeals } from "./discovery";
import { AuthzError, assertId, can } from "./policy";
import type { DataStore } from "./types";

interface SearchRow { id: string; owner_id: string; group_id: string | null; name: string; params: SearchInput; created_at: string }
interface DealRow { id: string; owner_id: string; group_id: string | null; deal: Deal; note: string | null; created_at: string }
interface GroupRow { id: string; name: string; created_by: string; created_at: string }
interface AlertRow {
  id: string; owner_id: string; name: string; params: SearchInput; max_price: number; currency: string;
  last_price: number | null; last_price_coverage?: PriceCoverage | null; last_checked_at: string | null; triggered_at: string | null; created_at: string;
}

interface ObservationRow {
  id: string; owner_id: string; alert_id: string | null; search_id: string | null; observed_at: string; price_total: number; currency: string;
  data_kind: DataKind; price_coverage?: PriceCoverage | null; provider: string; adults: number; depart_date: string; return_date: string | null;
}
interface NotificationRow {
  id: string; owner_id: string; alert_id: string; price_total: number; currency: string; data_kind: DataKind; price_coverage?: PriceCoverage | null; created_at: string; read_at: string | null;
}

const toObservation = (r: ObservationRow): PriceObservation => ({
  id: r.id, ownerId: r.owner_id, targetType: r.alert_id ? "alert" : "search", targetId: (r.alert_id ?? r.search_id)!, observedAt: r.observed_at,
  priceTotal: Number(r.price_total), currency: r.currency, dataKind: r.data_kind, priceCoverage: r.price_coverage ?? "unknown", provider: r.provider, adults: r.adults,
  departDate: r.depart_date, returnDate: r.return_date,
});
const toNotification = (r: NotificationRow): PriceNotification => ({
  id: r.id, ownerId: r.owner_id, alertId: r.alert_id, priceTotal: Number(r.price_total), currency: r.currency, dataKind: r.data_kind,
  priceCoverage: r.price_coverage ?? "unknown", createdAt: r.created_at, readAt: r.read_at,
});

const toSearch = (r: SearchRow): SavedSearch => ({ id: r.id, ownerId: r.owner_id, groupId: r.group_id, name: r.name, params: r.params, createdAt: r.created_at });
const toGroup = (r: GroupRow): Group => ({ id: r.id, name: r.name, createdBy: r.created_by, createdAt: r.created_at });
const toAlert = (r: AlertRow): PriceAlert => ({
  id: r.id, ownerId: r.owner_id, name: r.name, params: r.params, maxPrice: Number(r.max_price), currency: r.currency,
  lastPrice: r.last_price == null ? null : Number(r.last_price), lastPriceCoverage: r.last_price == null ? undefined : (r.last_price_coverage ?? "unknown"),
  lastCheckedAt: r.last_checked_at, triggeredAt: r.triggered_at, createdAt: r.created_at,
});

/** Raises on DB errors, mapping permission/not-found codes; never leaks raw DB messages to users. */
function check<T>(res: { data: T; error: PostgrestError | null }): T {
  if (!res.error) return res.data;
  if (res.error.code === "42501") throw new AuthzError("forbidden");
  if (res.error.code === "P0002") throw new AuthzError("not_found", "That invite code is invalid or has been replaced");
  if (res.error.code === "22023" || res.error.code === "23514") throw new AuthzError("invalid");
  console.error("[supabase]", res.error.code, res.error.message);
  throw new Error("Database request failed");
}

/** RLS does the enforcement; the explicit checks here give friendly errors and defence in depth. */
export class SupabaseStore implements DataStore {
  constructor(
    private sb: SupabaseClient,
    private userId: string,
  ) {}

  private async role(groupId: string): Promise<Role | undefined> {
    const rows = check(await this.sb.from("group_members").select("role").eq("group_id", groupId).eq("user_id", this.userId)) as { role: Role }[];
    return rows[0]?.role;
  }

  private async decorate(rows: DealRow[]): Promise<SavedDeal[]> {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const owners = [...new Set(rows.map((r) => r.owner_id))];
    const [reactions, profiles] = await Promise.all([
      this.sb.from("deal_reactions").select("deal_id,user_id,value").in("deal_id", ids),
      this.sb.from("profiles").select("id,display_name").in("id", owners),
    ]);
    const rx = check(reactions) as { deal_id: string; user_id: string; value: 1 | -1 }[];
    const names = new Map((check(profiles) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]));
    return rows.map((r) => ({
      id: r.id, ownerId: r.owner_id, groupId: r.group_id, deal: r.deal, note: r.note, createdAt: r.created_at,
      score: rx.filter((x) => x.deal_id === r.id).reduce((a, x) => a + x.value, 0),
      myReaction: rx.find((x) => x.deal_id === r.id && x.user_id === this.userId)?.value ?? null,
      ownerName: names.get(r.owner_id),
    }));
  }

  async listSearches() {
    const rows = check(await this.sb.from("saved_searches").select("*").is("group_id", null).eq("owner_id", this.userId).order("created_at", { ascending: false }));
    return (rows as SearchRow[]).map(toSearch);
  }

  async saveSearch(name: string, params: SearchInput, groupId: string | null) {
    if (groupId) {
      assertId(groupId);
      if (!can.shareToGroup(await this.role(groupId))) throw new AuthzError("not_found");
    }
    const row = check(await this.sb.from("saved_searches").insert({ owner_id: this.userId, group_id: groupId, name, params }).select().single());
    return toSearch(row as SearchRow);
  }

  async deleteSearch(id: string) {
    assertId(id);
    const rows = check(await this.sb.from("saved_searches").delete().eq("id", id).select("id"));
    if (!rows?.length) throw new AuthzError("not_found");
  }

  async listDeals() {
    const rows = check(await this.sb.from("saved_deals").select("*").is("group_id", null).eq("owner_id", this.userId).order("created_at", { ascending: false }));
    return this.decorate(rows as DealRow[]);
  }

  async getDeal(id: string) {
    try {
      assertId(id);
    } catch {
      return null;
    }
    const rows = check(await this.sb.from("saved_deals").select("*").eq("id", id)) as DealRow[];
    return rows.length ? (await this.decorate(rows))[0] : null;
  }

  async saveDeal(deal: Deal, groupId: string | null, note: string | null) {
    if (groupId) {
      assertId(groupId);
      if (!can.shareToGroup(await this.role(groupId))) throw new AuthzError("not_found");
    }
    const row = check(await this.sb.from("saved_deals").insert({ owner_id: this.userId, group_id: groupId, deal, note }).select().single());
    return (await this.decorate([row as DealRow]))[0];
  }

  async deleteDeal(id: string) {
    assertId(id);
    const rows = check(await this.sb.from("saved_deals").delete().eq("id", id).select("id"));
    if (!rows?.length) throw new AuthzError("not_found");
  }

  async react(dealId: string, value: 1 | -1 | null) {
    const d = await this.getDeal(dealId);
    if (!d?.groupId) throw new AuthzError("not_found");
    if (value == null) check(await this.sb.from("deal_reactions").delete().eq("deal_id", dealId).eq("user_id", this.userId));
    else check(await this.sb.from("deal_reactions").upsert({ deal_id: dealId, user_id: this.userId, value }));
  }

  async listGroups(): Promise<GroupSummary[]> {
    const mine = check(await this.sb.from("group_members").select("role, groups(id,name,created_by,created_at)").eq("user_id", this.userId)) as unknown as {
      role: Role;
      groups: GroupRow;
    }[];
    if (!mine.length) return [];
    const all = check(await this.sb.from("group_members").select("group_id").in("group_id", mine.map((m) => m.groups.id))) as { group_id: string }[];
    return mine.map((m) => ({ ...toGroup(m.groups), myRole: m.role, memberCount: all.filter((x) => x.group_id === m.groups.id).length }));
  }

  async getGroup(id: string): Promise<GroupDetail | null> {
    try {
      assertId(id);
    } catch {
      return null;
    }
    const role = await this.role(id);
    if (!role) return null;
    const [g, members, searches, deals, invite] = await Promise.all([
      this.sb.from("groups").select("*").eq("id", id).single(),
      this.sb.from("group_members").select("user_id, role").eq("group_id", id),
      this.sb.from("saved_searches").select("*").eq("group_id", id).order("created_at", { ascending: false }),
      this.sb.from("saved_deals").select("*").eq("group_id", id).order("created_at", { ascending: false }),
      this.sb.from("group_invites").select("code").eq("group_id", id),
    ]);
    const memberRows = check(members) as { user_id: string; role: Role }[];
    const profiles = check(await this.sb.from("profiles").select("id,display_name").in("id", memberRows.map((m) => m.user_id))) as { id: string; display_name: string }[];
    const names = new Map(profiles.map((p) => [p.id, p.display_name]));
    const decorated = await this.decorate(check(deals) as DealRow[]);
    return {
      ...toGroup(check(g) as GroupRow),
      myRole: role,
      memberCount: memberRows.length,
      members: memberRows.map((m) => ({ userId: m.user_id, role: m.role, displayName: names.get(m.user_id) ?? "Traveller" })),
      searches: (check(searches) as SearchRow[]).map(toSearch),
      deals: decorated.sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
      inviteCode: (check(invite) as { code: string }[])[0]?.code,
    };
  }

  async createGroup(name: string) {
    const id = check(await this.sb.rpc("create_group", { p_name: name })) as string;
    return toGroup(check(await this.sb.from("groups").select("*").eq("id", id).single()) as GroupRow);
  }

  async joinGroup(code: string) {
    const id = check(await this.sb.rpc("join_group", { p_code: code })) as string;
    return toGroup(check(await this.sb.from("groups").select("*").eq("id", id).single()) as GroupRow);
  }

  async rotateInvite(groupId: string) {
    assertId(groupId);
    return check(await this.sb.rpc("rotate_invite", { p_group: groupId })) as string;
  }

  async setRole(groupId: string, userId: string, role: Exclude<Role, "owner">) {
    assertId(groupId);
    assertId(userId);
    const rows = check(await this.sb.from("group_members").update({ role }).eq("group_id", groupId).eq("user_id", userId).select("user_id"));
    if (!rows?.length) throw new AuthzError("forbidden");
  }

  async removeMember(groupId: string, userId: string) {
    assertId(groupId);
    assertId(userId);
    const rows = check(await this.sb.from("group_members").delete().eq("group_id", groupId).eq("user_id", userId).select("user_id"));
    if (!rows?.length) throw new AuthzError("forbidden");
  }

  async listAlerts() {
    const rows = check(await this.sb.from("price_alerts").select("*").eq("owner_id", this.userId).order("created_at", { ascending: false }));
    return (rows as AlertRow[]).map(toAlert);
  }

  async createAlert(name: string, params: SearchInput, maxPrice: number) {
    const row = check(
      await this.sb.from("price_alerts").insert({ owner_id: this.userId, name, params, max_price: maxPrice, currency: params.currency }).select().single(),
    );
    return toAlert(row as AlertRow);
  }

  async recordAlertCheck(id: string, lowest: number | null, priceCoverage: PriceCoverage = "unknown") {
    assertId(id);
    const existing = check(await this.sb.from("price_alerts").select("*").eq("id", id)) as AlertRow[];
    if (!existing.length) throw new AuthzError("not_found");
    const at = new Date().toISOString();
    const triggered = lowest != null && priceCoverage !== "unknown" && lowest <= Number(existing[0].max_price);
    const row = check(
      await this.sb
        .from("price_alerts")
        .update({ last_price: lowest, last_price_coverage: lowest == null ? null : priceCoverage, last_checked_at: at, ...(triggered ? { triggered_at: at } : {}) })
        .eq("id", id)
        .select()
        .single(),
    );
    return toAlert(row as AlertRow);
  }

  async deleteAlert(id: string) {
    assertId(id);
    const rows = check(await this.sb.from("price_alerts").delete().eq("id", id).select("id"));
    if (!rows?.length) throw new AuthzError("not_found");
  }

  async recordObservation(o: NewObservation) {
    assertId(o.targetId);
    // RLS rejects targets the user doesn't own (and group searches) with 42501.
    const row = check(
      await this.sb
        .from("price_observations")
        .insert({
          owner_id: this.userId,
          alert_id: o.targetType === "alert" ? o.targetId : null,
          search_id: o.targetType === "search" ? o.targetId : null,
          price_total: o.priceTotal, currency: o.currency, data_kind: o.dataKind, price_coverage: o.priceCoverage ?? "unknown", provider: o.provider, adults: o.adults,
          depart_date: o.departDate, return_date: o.returnDate,
        })
        .select()
        .single(),
    );
    return toObservation(row as ObservationRow);
  }

  async listObservations(targetId: string, limit = 30) {
    assertId(targetId); // also keeps the id safe inside the or() filter string
    const rows = check(
      await this.sb
        .from("price_observations")
        .select("*")
        .eq("owner_id", this.userId)
        .or(`alert_id.eq.${targetId},search_id.eq.${targetId}`)
        .order("observed_at", { ascending: false })
        .limit(limit),
    );
    return (rows as ObservationRow[]).map(toObservation);
  }

  async createNotification(n: NewNotification) {
    assertId(n.alertId);
    const row = check(
      await this.sb
        .from("price_notifications")
        .insert({ owner_id: this.userId, alert_id: n.alertId, price_total: n.priceTotal, currency: n.currency, data_kind: n.dataKind, price_coverage: n.priceCoverage ?? "unknown" })
        .select()
        .single(),
    );
    return toNotification(row as NotificationRow);
  }

  async listNotifications(alertId?: string) {
    let q = this.sb.from("price_notifications").select("*").eq("owner_id", this.userId);
    if (alertId !== undefined) {
      assertId(alertId);
      q = q.eq("alert_id", alertId);
    }
    const rows = check(await q.order("created_at", { ascending: false }).limit(50));
    return (rows as NotificationRow[]).map(toNotification);
  }

  async markNotificationsRead(id?: string) {
    let q = this.sb.from("price_notifications").update({ read_at: new Date().toISOString() }).eq("owner_id", this.userId).is("read_at", null);
    if (id !== undefined) {
      assertId(id);
      q = q.eq("id", id);
    }
    check(await q.select("id"));
  }

  async listDiscoveryDeals() {
    return readDiscoveryDeals(this.sb, Date.now(), publishCachedAllowed());
  }
}
