import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseKey, supabaseUrl } from "@/lib/env";

/** Upper bound on the cookie refresh, so a slow Supabase never stalls every page. */
const REFRESH_TIMEOUT_MS = 5_000;

/**
 * Refreshes the Supabase auth cookie on navigation. Authorization itself happens server-side per request (getSession()).
 * Fails secure: if Supabase errors, throws, or hangs, the request continues with its original cookies and no new auth
 * cookies are set. This proxy never decides that anyone is signed in.
 */
export async function proxy(request: NextRequest) {
  // supabaseKey() uses ||, so an empty publishable key does not hide the anon key.
  const url = supabaseUrl();
  const key = supabaseKey();
  if (!url || !key) return NextResponse.next();

  let response = NextResponse.next({ request });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const sb = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    });
    await Promise.race([
      sb.auth.getUser(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`timed out after ${REFRESH_TIMEOUT_MS} ms`)), REFRESH_TIMEOUT_MS);
      }),
    ]);
  } catch (err) {
    // Only the error's class name is logged: messages could echo request details. No tokens or cookies.
    console.warn("[proxy] Supabase session refresh failed; continuing without refreshing auth cookies:", err instanceof Error ? err.name : typeof err);
    return NextResponse.next();
  } finally {
    clearTimeout(timer);
  }
  return response;
}

export const config = {
  // api/health is excluded so health probes never depend on (or call) Supabase.
  matcher: ["/((?!_next/static|_next/image|icon.svg|brand/|manifest.webmanifest|api/health).*)"],
};
