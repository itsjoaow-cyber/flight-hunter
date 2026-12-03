import type { NextConfig } from "next";

import { UNSPLASH_QUERY } from "./src/lib/destinations/photo-types";

const dev = process.env.NODE_ENV !== "production";
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

// shortcut: 'unsafe-inline' scripts because Next injects inline bootstrap scripts; switch to a nonce-based CSP (see Next CSP guide) if stricter isolation is needed.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${supabase}`.trim(),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  // Airline handoffs POST to Google's booking endpoint (src/components/airline-check.tsx).
  "form-action 'self' https://www.google.com",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Destination photos (src/data/destination-photos.json) are fetched, resized and cached by our own image optimizer,
  // so pages load them from /_next/image and the CSP stays img-src 'self'.
  // Exact query string (the one photos.ts emits): no other sizes, overlays or cache-busting variants can be requested
  // through our optimizer. Disk cache and source size are capped so the proxy can't be used to fill the server.
  images: {
    remotePatterns: ["/photo-*", "/flagged/photo-*"].map((pathname) => ({ protocol: "https" as const, hostname: "images.unsplash.com", pathname, search: UNSPLASH_QUERY })),
    maximumDiskCacheSize: 500_000_000,
    maximumResponseBody: 5_000_000,
  },
  // Tailwind v4 runs as a Turbopack loader (no postcss.config); removing this leaves the app unstyled.
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
        ],
      },
    ];
  },
};

export default nextConfig;
