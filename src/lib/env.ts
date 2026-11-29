/** Which optional integrations are configured. Values are read at request time on the server. */
export const supabaseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey = () =>
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const isSupabaseConfigured = () => Boolean(supabaseUrl() && supabaseKey());
export const isDemoAuth = () => !isSupabaseConfigured();
