import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { OfflineBanner } from "@/components/offline-banner";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

// Inter (UI fallback until Satoshi lands) and Exo 2 (logo only) are SIL OFL 1.1 fonts; licences in src/fonts.
const inter = localFont({ src: "../fonts/inter-latin-wght.woff2", variable: "--font-inter", weight: "100 900", display: "swap" });
const exo2 = localFont({
  src: [
    { path: "../fonts/exo2-latin-wght.woff2", style: "normal" },
    { path: "../fonts/exo2-latin-wght-italic.woff2", style: "italic" },
  ],
  variable: "--font-exo2",
  weight: "100 900",
  display: "swap",
});
const geistMono = localFont({ src: "../../node_modules/next/dist/next-devtools/server/font/geist-mono-latin.woff2", variable: "--font-geist-mono", weight: "100 900", display: "swap" });

export const metadata: Metadata = {
  title: { default: "NIP Hunter · Travel without limits", template: "%s · NIP Hunter" },
  description: "Hunt smarter. Fly cheaper. Live more. Live flight prices, exact airline handoffs and honest comparisons.",
  applicationName: "NIP Hunter",
};

export const viewport: Viewport = {
  themeColor: "#020b19",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} ${exo2.variable} ${geistMono.variable} flex min-h-dvh flex-col font-sans`}>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:text-ink focus:shadow">
          Skip to content
        </a>
        <OfflineBanner />
        <SiteHeader />
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 sm:py-10 md:pb-10">
          {children}
        </main>
        <footer className="border-t border-line px-4 py-6 pb-28 text-xs text-muted md:pb-6">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:justify-between">
            <p>
              NIP Hunter finds and compares fares. It does not sell tickets. Prices change constantly: always confirm the final price with the airline or booking site.
            </p>
            <Link href="/privacy" className="inline-flex min-h-11 shrink-0 items-center underline">
              Privacy &amp; security
            </Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
