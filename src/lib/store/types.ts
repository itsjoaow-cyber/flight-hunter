import type {
  Deal, Group, GroupDetail, GroupSummary, NewNotification, NewObservation, PriceAlert, PriceCoverage, PriceNotification, PriceObservation, Role, SavedDeal, SavedSearch, SearchInput,
} from "@/lib/types";
import type { DiscoveryDeal } from "@/lib/discovery/types";

/** Data access for one signed-in user. Every method enforces that user's permissions. */
export interface DataStore {
  listSearches(): Promise<SavedSearch[]>;
  saveSearch(name: string, params: SearchInput, groupId: string | null): Promise<SavedSearch>;
  deleteSearch(id: string): Promise<void>;

  listDeals(): Promise<SavedDeal[]>;
  getDeal(id: string): Promise<SavedDeal | null>;
  saveDeal(deal: Deal, groupId: string | null, note: string | null): Promise<SavedDeal>;
  deleteDeal(id: string): Promise<void>;
  react(dealId: string, value: 1 | -1 | null): Promise<void>;

  listGroups(): Promise<GroupSummary[]>;
  getGroup(id: string): Promise<GroupDetail | null>;
  createGroup(name: string): Promise<Group>;
  joinGroup(code: string): Promise<Group>;
  rotateInvite(groupId: string): Promise<string>;
  setRole(groupId: string, userId: string, role: Exclude<Role, "owner">): Promise<void>;
  removeMember(groupId: string, userId: string): Promise<void>;

  listAlerts(): Promise<PriceAlert[]>;
  createAlert(name: string, params: SearchInput, maxPrice: number): Promise<PriceAlert>;
  recordAlertCheck(id: string, lowest: number | null, priceCoverage?: PriceCoverage): Promise<PriceAlert>;
  deleteAlert(id: string): Promise<void>;

  /** Price history: only on the user's own alerts and private saved searches. Newest first. */
  recordObservation(o: NewObservation): Promise<PriceObservation>;
  listObservations(targetId: string, limit?: number): Promise<PriceObservation[]>;

  /** In-app notifications for the user's own alerts. Newest first; `alertId` narrows to one alert. */
  createNotification(n: NewNotification): Promise<PriceNotification>;
  listNotifications(alertId?: string): Promise<PriceNotification[]>;
  /** Marks one notification read, or all of them when `id` is omitted. */
  markNotificationsRead(id?: string): Promise<void>;

  /** Public discovery deals (same for every reader; anonymous visitors use src/lib/store/public.ts). */
  listDiscoveryDeals(): Promise<DiscoveryDeal[]>;
}
