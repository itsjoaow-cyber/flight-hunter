import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests against a production build in demo mode: no provider keys, so every fare is labelled sample data and
 * no paid request can be made. Run `npm run build` first, then `npm run test:e2e`.
 * Locally, PW_CHANNEL=chrome (or msedge) uses an installed browser instead of downloading Chromium.
 * NEXT_PUBLIC_* values are baked in at build time: build without Supabase/site-URL values in .env.local (as CI does), or
 * the server below runs against them despite the overrides. Provider keys are read at runtime, so those overrides always hold.
 */
const PORT = 3100;
const channel = process.env.PW_CHANNEL;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false, // one demo server with in-memory data and real rate limits
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "retain-on-failure", ...(channel ? { channel } : {}) },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...(channel ? { channel } : {}) }, testIgnore: /mobile\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"], ...(channel ? { channel } : {}) }, testMatch: /(mobile|a11y)\.spec\.ts/ },
  ],
  webServer: {
    command: `npx next start -p ${PORT} -H 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      ALLOW_DEMO_AUTH: "1",
      ALLOW_DEMO_ADMIN: "",
      // Empty values override .env.local, so a developer's real keys are never used by the browser tests.
      SERPAPI_API_KEY: "",
      DUFFEL_ACCESS_TOKEN: "",
      TRAVELPAYOUTS_TOKEN: "",
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
    },
  },
});
