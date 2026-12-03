/** Which optional integrations are configured. Values are read at request time on the server. */
export const supabaseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL || "";
export const supabaseKey = () =>
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""; // || so an empty var does not hide the other
export const isSupabaseConfigured = () => Boolean(supabaseUrl() && supabaseKey());
/**
 * Demo sign-in (shared in-memory personas) is for development. A production build only offers it with ALLOW_DEMO_AUTH=1,
 * meant for a private local test server: a public deploy that merely forgot its Supabase settings must not expose it.
 */
export const isDemoAuth = () => !isSupabaseConfigured() && (process.env.NODE_ENV !== "production" || process.env.ALLOW_DEMO_AUTH === "1");
/** Production without Supabase and without the demo opt-in: sign-in is unavailable. */
export const isAuthUnavailable = () => !isSupabaseConfigured() && !isDemoAuth();
