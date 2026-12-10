import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { DiscoveryDeal } from "@/lib/discovery/types";
import { publishCachedAllowed } from "@/lib/discovery/visibility";
import { isDemoAuth, isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/env";
import { demoDb } from "./demo-db";
import { memoryDiscoveryDeals, readDiscoveryDeals } from "./discovery";
import type { DataStore } from "./types";

/** The public part of DataStore: readable by anyone, signed in or not. */
export type PublicReader = Pick<DataStore, "listDiscoveryDeals">;

/**
 * Reader for anonymous visitors. With Supabase it uses the publishable key with no session, so RLS applies exactly as
 * for the `anon` role. In demo mode it reads the in-memory demo database, which holds no discovery deals, so demo mode
 * never shows fixtures as deals. Without either, there is nothing to read.
 * Any database error is thrown; callers show the paused/empty state.
 */
export function publicReader(): PublicReader {
  if (isSupabaseConfigured()) {
    const sb = createClient(supabaseUrl(), supabaseKey(), { auth: { persistSession: false, autoRefreshToken: false } });
    return { listDiscoveryDeals: () => readDiscoveryDeals(sb, Date.now(), publishCachedAllowed()) };
  }
  if (isDemoAuth())
    return { listDiscoveryDeals: async (): Promise<DiscoveryDeal[]> => memoryDiscoveryDeals(demoDb().discoveryDeals, Date.now(), publishCachedAllowed()) };
  return { listDiscoveryDeals: async () => [] };
}
