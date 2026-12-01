import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { OfflineBanner } from "@/components/offline-banner";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const geistSans = localFont({ src: "../../node_modules/next/dist/next-devtools/server/font/geist-latin.woff2", variable: "--font-geist-sans", weight: "100 900", display: "swap" });
const geistMono = localFont({ src: "../../node_modules/next/dist/next-devtools/server/font/geist-mono-latin.woff2", variable: "--font-geist-mono", weight: "100 900", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Flight Hunter", template: "%s · Flight Hunter" },
  description: "Find unusually good flight deals and shortlist them with friends.",
  applicationName: "Flight Hunter",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f4f1" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0d10" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} flex min-h-dvh flex-col font-sans`}>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:text-ink focus:shadow">
          Skip to content
        </a>
        <OfflineBanner />
        <SiteHeader />
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-10">
          {children}
        </main>
        <footer className="border-t border-line px-4 py-6 text-xs text-muted">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:justify-between">
            <p>
              Flight Hunter finds and compares fares. It does not sell tickets. Prices change constantly: always confirm the final price with the airline or booking site.
            </p>
            <Link href="/privacy" className="shrink-0 underline">
              Privacy &amp; security
            </Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
