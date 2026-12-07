import type { Role } from "@/lib/types";

/**
 * Authorization rules shared by the demo store and server actions.
 * The Supabase RLS policies in supabase/migrations mirror these exactly; change both together.
 */
export class AuthzError extends Error {
  constructor(
    public code: "not_found" | "forbidden" | "invalid",
    message = code === "not_found" ? "Not found" : code === "forbidden" ? "You don't have permission to do that" : "Invalid request",
  ) {
    super(message);
  }
}

interface Owned {
  ownerId: string;
  groupId: string | null;
}

export const can = {
  /** Private items: owner only. Group items: any member of that group. */
  viewItem: (item: Owned, userId: string, roleInItemGroup?: Role) =>
    item.groupId == null ? item.ownerId === userId : roleInItemGroup != null,
  /** Creator, or an admin/owner of the group the item is shared to. */
  deleteItem: (item: Owned, userId: string, roleInItemGroup?: Role) =>
    item.groupId == null
      ? item.ownerId === userId
      : roleInItemGroup != null && (item.ownerId === userId || roleInItemGroup === "owner" || roleInItemGroup === "admin"),
  shareToGroup: (role?: Role) => role != null,
  react: (role?: Role) => role != null,
  manageInvites: (role?: Role) => role === "owner" || role === "admin",
  changeRoles: (role?: Role) => role === "owner",
  removeMember: (actor: Role | undefined, target: Role, isSelf: boolean) =>
    isSelf ? target !== "owner" : (actor === "owner" && target !== "owner") || (actor === "admin" && target === "member"),
  /** Price history and notifications attach only to the user's own alert or private saved search (never a group one). */
  track: (target: Owned, userId: string) => target.groupId == null && target.ownerId === userId,
  /** Observations and notifications are visible to, and changeable by, their owner only. */
  ownRow: (row: { ownerId: string }, userId: string) => row.ownerId === userId,
  /**
   * Discovery deals are public, signed in or not. RLS (discovery_deals_public_read) allows published, unexpired cached
   * or verified rows; the app is stricter and hides cached rows unless DISCOVERY_PUBLISH_CACHED=1.
   */
  viewDiscoveryDeal: (row: { published: boolean; status: string; expiresAt: string }, now: number, allowCached: boolean) =>
    row.published && Date.parse(row.expiresAt) > now && (row.status === "verified" || (row.status === "cached" && allowCached)),
};

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function assertId(id: unknown): asserts id is string {
  if (typeof id !== "string" || !UUID_RE.test(id)) throw new AuthzError("not_found");
}
