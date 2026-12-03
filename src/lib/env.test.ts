import { afterEach, describe, expect, it, vi } from "vitest";
import { isAuthUnavailable, isDemoAuth } from "./env";

afterEach(() => vi.unstubAllEnvs());
const env = (vars: Record<string, string>) => {
  for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "ALLOW_DEMO_AUTH"]) vi.stubEnv(k, "");
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
};

describe("auth mode", () => {
  it("offers demo accounts in development without Supabase", () => {
    env({ NODE_ENV: "development" });
    expect([isDemoAuth(), isAuthUnavailable()]).toEqual([true, false]);
  });

  it("never offers demo accounts on a production build that merely lacks Supabase", () => {
    env({ NODE_ENV: "production" });
    expect([isDemoAuth(), isAuthUnavailable()]).toEqual([false, true]);
  });

  it("allows demo accounts in production only with the explicit private-server opt-in", () => {
    env({ NODE_ENV: "production", ALLOW_DEMO_AUTH: "1" });
    expect([isDemoAuth(), isAuthUnavailable()]).toEqual([true, false]);
  });

  it("uses Supabase whenever it is configured, opt-in or not", () => {
    env({ NODE_ENV: "production", ALLOW_DEMO_AUTH: "1", NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "k" });
    expect([isDemoAuth(), isAuthUnavailable()]).toEqual([false, false]);
  });
});
