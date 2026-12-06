import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isAuthUnavailable, isDemoAuth } from "@/lib/env";
import { DEMO_PERSONAS, demoDb } from "@/lib/store/demo-db";
import { MemoryStore } from "@/lib/store/memory";
import { SupabaseStore } from "@/lib/store/supabase";
import type { DataStore } from "@/lib/store/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { User } from "@/lib/types";
import { DEMO_COOKIE, verifyToken } from "./sign";

interface Session {
  user: User;
  store: DataStore;
}

/** Current session, verified server-side on every request (deduplicated per render). */
export const getSession = cache(async (): Promise<Session | null> => {
  // Read the request first, in every mode: returning before touching cookies would let Next prerender pages that check
  // the session as "signed out" at build time, and the env (ALLOW_DEMO_AUTH, Supabase) is only known at runtime.
  const jar = await cookies();
  if (isAuthUnavailable()) return null;
  if (isDemoAuth()) {
    const id = verifyToken("demo-session", jar.get(DEMO_COOKIE)?.value);
    const persona = DEMO_PERSONAS.find((p) => p.id === id);
    if (!persona) return null;
    return { user: { id: persona.id, displayName: persona.displayName, demo: true }, store: new MemoryStore(demoDb(), persona.id) };
  }
  // Fail secure: any Supabase error, throw, or bad response is the signed-out state (never demo mode, never a cached user),
  // so an auth outage shows signed-out pages instead of crashing them.
  let sb: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  let data: Awaited<ReturnType<typeof sb.auth.getUser>>["data"];
  try {
    sb = await createSupabaseServerClient();
    // getUser() validates the JWT with Supabase Auth; never trust getSession() alone on the server.
    const res = await sb.auth.getUser();
    if (res.error || !res.data?.user) return null;
    data = res.data;
  } catch (err) {
    // Only the error's class name: messages could echo request details. No tokens or cookies.
    console.warn("[auth] Supabase user check failed; treating the request as signed out:", err instanceof Error ? err.name : typeof err);
    return null;
  }
  const meta = data.user.user_metadata as { display_name?: string };
  return {
    user: { id: data.user.id, email: data.user.email, displayName: meta.display_name || data.user.email?.split("@")[0] || "Traveller", demo: false },
    store: new SupabaseStore(sb, data.user.id),
  };
});

export async function requireSession(next = "/"): Promise<Session> {
  const s = await getSession();
  if (!s) redirect(`/login?next=${encodeURIComponent(next)}`);
  return s;
}
